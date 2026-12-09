"""Pack delivery meshes against one independent carat in each legacy mesh family.

Only deployment copies are rewritten. Each reconstruction is byte-checked against
the unpacked legacy model; the browser needs an ordinary gzip decoder and at most
one additional mesh fetch. Zstandard is used only at build time to find matches.
"""
from concurrent.futures import ThreadPoolExecutor
from ctypes import CDLL, c_int, c_size_t, c_void_p
from ctypes.util import find_library
from itertools import combinations
from pathlib import Path
import argparse
import gzip
import struct
import subprocess
import sys
import zlib

import numpy as np


HEADER = struct.Struct("<4sBBHII")
WEIGHTS = {"100", "150", "200", "300", "400"}
LIB = CDLL(find_library("zstd") or "libzstd.so.1")


def api(name, result, *args):
    fn = getattr(LIB, "ZSTD_" + name)
    fn.restype = result
    fn.argtypes = list(args)
    return fn


new = api("createCCtx", c_void_p)
free = api("freeCCtx", c_size_t, c_void_p)
parameter = api("CCtx_setParameter", c_size_t, c_void_p, c_int, c_int)
set_prefix = api("CCtx_refPrefix", c_size_t, c_void_p, c_void_p, c_size_t)
sequence_bound = api("sequenceBound", c_size_t, c_size_t)
find_sequences = api("generateSequences", c_size_t, c_void_p, c_void_p, c_size_t, c_void_p, c_size_t)
is_error = api("isError", c_int, c_size_t)


def checked(result):
    if is_error(result):
        raise RuntimeError("Unable to search mesh for matching sequences")
    return result


def sequences(base, source):
    context = new()
    if not context:
        raise MemoryError("Cannot allocate mesh matcher")
    try:
        checked(parameter(context, 100, 13))  # ZSTD_c_compressionLevel
        checked(parameter(context, 101, 24))  # ZSTD_c_windowLog
        checked(set_prefix(context, base, len(base)))
        out = np.empty((sequence_bound(len(source)), 4), dtype="<u4")
        length = checked(find_sequences(context, out.ctypes.data, len(out), source, len(source)))
        offset, literals, match, _ = out[:length].astype("int64").T
        destination = np.cumsum(literals + match) - match
        return destination, offset, match
    finally:
        free(context)


def copy_payload(base, source, events, threshold):
    destination, offset, count = events
    origin = destination - offset
    external = (origin >= -len(base)) & (origin + count <= 0)
    # Gzip already finds short-window copies; keep only its long-range misses.
    distant = (origin >= 0) & (offset > 32768)
    use = (count >= threshold) & (external | distant)
    at, distance, lengths = destination[use], offset[use], count[use]
    if not len(at):
        return None
    ends = np.r_[0, at + lengths]
    literals = b"".join(source[a:b] for a, b in zip(ends, np.r_[at, len(source)]))
    # Group corresponding bytes so gzip sees the repeated high bytes and small
    # lengths. Distances to the same region tend to differ only by a few bytes.
    instructions = np.stack((at - ends[:-1], lengths, np.diff(distance, prepend=0)), axis=1).astype("<u4")
    return len(at), instructions.view("u1").reshape(-1, 12).T.tobytes() + literals


def best_candidate(base, source):
    events = sequences(base, source)
    candidates = []
    for threshold in (10, 20):
        result = copy_payload(base, source, events, threshold)
        if result:
            count, data = result
            candidates.append((0, count, data))
    if len(base) == len(source):
        xor = np.frombuffer(base, "u1") ^ np.frombuffer(source, "u1")
        candidates.append((1, 0, xor.tobytes()))
    return min(candidates, key=lambda c: len(zlib.compress(c[2], 4)), default=None)


def reconstruct(base, envelope):
    magic, version, mode, _, total, count = HEADER.unpack_from(envelope)
    assert magic == b"DN3R" and version in (1, 2)
    inner = gzip.decompress(envelope[HEADER.size:])
    if mode == 1:
        return (np.frombuffer(inner, "u1") ^ np.frombuffer(base, "u1")).tobytes()
    metadata = np.frombuffer(inner, "u1", count=count * 12).reshape(12, count).T.copy().view("<u4").reshape(count, 3)
    literal_at = count * 12
    out = bytearray()
    distance = 0
    for literals, size, delta in metadata.tolist():
        out += inner[literal_at:literal_at + literals]
        literal_at += literals
        distance = (distance + delta) & 0xffffffff
        start = len(out) - distance
        if start < 0:
            i = len(base) + start
            assert i >= 0 and i + size <= len(base)
            out += base[i:i + size]
        else:
            assert distance > 0
            # A repeated match may overlap the write pointer.
            while size:
                n = min(size, len(out) - start)
                assert n > 0
                out += out[start:start + n]
                start += n
                size -= n
    out += inner[literal_at:]
    assert len(out) == total
    return bytes(out)


def compact_family(directory, files=None):
    if files is None:
        weights = WEIGHTS | {"250"} if directory.parent.name == "prong-studs" else WEIGHTS
        files = {int(p.stem): p for p in directory.glob("*.bin") if p.stem in weights}
    if len(files) < 2:
        return 0, 0
    originals = {weight: p.read_bytes() for weight, p in files.items()}
    if any(b[:4] == b"DN3R" for b in originals.values()):
        return 0, 0  # The build step already completed for this directory.
    meshes = {weight: gzip.decompress(b) if b.startswith(b"\x1f\x8b") else b for weight, b in originals.items()}
    if not all(b[:4] in (b"DN3S", b"DN3D", b"DN3Q", b"DN3M", b"DN3N") for b in meshes.values()):
        return 0, 0
    sizes = {}
    for base in meshes:
        for target, raw in meshes.items():
            if base == target:
                continue
            candidate = best_candidate(meshes[base], raw)
            if candidate:
                sizes[base, target] = len(zlib.compress(candidate[2], 4)) + HEADER.size + 16
    # Retain one or two independent base files. Every compressed variant costs at
    # most one extra request; the second base is chosen only when it saves space.
    def plan(anchors):
        choices = {}
        for target in files.keys() - set(anchors):
            base = min(anchors, key=lambda b: sizes.get((b, target), float("inf")))
            if sizes.get((base, target), float("inf")) + 2048 < len(originals[target]):
                choices[target] = base
        return choices
    def total(choices):
        return sum(len(originals[t]) - sizes[b, t] for t, b in choices.items())
    plans = [plan(a) for n in (1, 2) for a in combinations(sorted(meshes), n)]
    best = max(plans, key=total)
    saved = 0
    for target, base in best.items():
        raw = meshes[target]
        mode, count, payload = best_candidate(meshes[base], raw)
        packed = HEADER.pack(b"DN3R", 1, mode, base, len(raw), count) + gzip.compress(payload, compresslevel=9, mtime=0)
        if len(packed) >= len(originals[target]):
            continue
        if reconstruct(meshes[base], packed) != raw:
            raise ValueError(f"Mesh reconstruction mismatch: {files[target]}")
        files[target].write_bytes(packed)
        saved += len(originals[target]) - len(packed)
    return len(best), saved


def compact_bezel_backs(directory):
    # Each closed mounting adds a plate to the otherwise identical open mounting.
    # Encode these differences before compacting the open mountings across carats.
    open_files = {int(p.name.split("-")[0]): p for p in directory.glob("*-open.bin")}
    if not open_files:
        return 0, 0
    if any(p.read_bytes()[:4] == b"DN3R" for p in open_files.values()):
        return 0, 0
    saved, changed = 0, 0
    for weight, open_file in open_files.items():
        target = directory / f"{weight}-closed.bin"
        if not target.exists():
            continue
        original = target.read_bytes()
        if original[:4] == b"DN3R":
            continue
        base = gzip.decompress(open_file.read_bytes())
        raw = gzip.decompress(original)
        candidate = best_candidate(base, raw)
        if candidate is None:
            continue
        mode, count, payload = candidate
        envelope = HEADER.pack(b"DN3R", 2, mode, weight, len(raw), count)
        packed = envelope + gzip.compress(payload, compresslevel=9, mtime=0)
        if len(packed) >= len(original):
            continue
        if reconstruct(base, packed) != raw:
            raise ValueError(f"Closed pendant reconstruction mismatch: {target}")
        target.write_bytes(packed)
        saved += len(original) - len(packed)
        changed += 1
    open_count, open_saved = compact_family(directory, open_files)
    return changed + open_count, saved + open_saved


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("models", type=Path)
    args = parser.parse_args()
    if not args.models.is_dir():
        parser.error("delivery model directory is missing")
    dirs = sorted({p.parent for p in args.models.rglob("*.bin")
                   if p.stem in WEIGHTS and "pendant-fancy-halo" not in p.parts})
    with ThreadPoolExecutor(max_workers=3) as pool:
        stats = list(pool.map(compact_family, dirs))
        bezel_root = args.models / "pendant-bezel"
        if bezel_root.is_dir():
            stats.extend(pool.map(compact_bezel_backs, (p for p in bezel_root.iterdir() if p.is_dir())))
    print(f"Verified {sum(n for n, _ in stats)} reference meshes, saving {sum(s for _, s in stats):,} bytes.", flush=True)
    subprocess.run([sys.executable, str(Path(__file__).with_name("optimize-model-gzip.py")),
                    str(args.models), "--references"], check=True)
