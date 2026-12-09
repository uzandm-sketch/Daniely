"""Repack gzip model payloads losslessly using the catalogue's range decoder."""
import gzip
import lzma
import struct
import sys
import zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

def compact(path):
    original = path.read_bytes()
    prefix = 16 if original.startswith(b"DN3R") else 0
    if original[prefix:prefix + 2] != b"\x1f\x8b":
        return 0
    decoded = gzip.decompress(original[prefix:])
    if decoded.startswith(b"DNLZ"):
        return 0
    lz = {"id": lzma.FILTER_LZMA1, "preset": 6, "dict_size": 1 << 22, "lc": 3, "lp": 0, "pb": 2}
    best = original
    for distance in (0, 1, 2, 4):
        filters = ([{"id": lzma.FILTER_DELTA, "dist": distance}] if distance else []) + [lz]
        compressed = lzma.compress(decoded, format=lzma.FORMAT_RAW, filters=filters)
        header = b"DNLZ" + struct.pack("<IIB", len(decoded), zlib.crc32(decoded), distance)
        candidate = original[:prefix] + gzip.compress(header + compressed, compresslevel=1, mtime=0)
        if len(candidate) < len(best):
            if lzma.decompress(compressed, format=lzma.FORMAT_RAW, filters=filters) != decoded:
                raise ValueError(f"Invalid compressed model at {path}")
            best = candidate
    if len(best) + 512 >= len(original):
        return 0
    path.write_bytes(best)
    return len(original) - len(best)


if __name__ == "__main__":
    files = sorted(path for directory in sys.argv[1:] for suffix in ("*.bin", "*.pack", "*.ogv")
                   for path in Path(directory).rglob(suffix))
    with ThreadPoolExecutor(max_workers=4) as pool:
        savings = list(pool.map(compact, files))
    print("Verified", sum(bool(n) for n in savings), "compressed model streams, saving", sum(savings), "bytes.")
