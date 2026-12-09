"""Recompress delivery meshes without changing any decoded bytes."""
import ctypes
import ctypes.util
import gzip
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

library = ctypes.util.find_library("deflate")
if not library:
    # The gzip files produced by Node also work on hosts without libdeflate.
    sys.exit(0)

api = ctypes.CDLL(library)
pointer, size = ctypes.c_void_p, ctypes.c_size_t
api.libdeflate_alloc_compressor.argtypes = [ctypes.c_int]
api.libdeflate_alloc_compressor.restype = pointer
api.libdeflate_gzip_compress_bound.argtypes = [pointer, size]
api.libdeflate_gzip_compress_bound.restype = size
api.libdeflate_gzip_compress.argtypes = [pointer, pointer, size, pointer, size]
api.libdeflate_gzip_compress.restype = size
api.libdeflate_free_compressor.argtypes = [pointer]
api.libdeflate_free_compressor.restype = None


def compact(path, references_only=False):
    existing = path.read_bytes()
    reference = existing.startswith(b"DN3R")
    if references_only and not reference and path.suffix != ".pack":
        return
    prefix = existing[:16] if reference else b""
    original = existing[len(prefix):]
    mesh = gzip.decompress(original)
    encoder = api.libdeflate_alloc_compressor(12)
    if not encoder:
        raise MemoryError("Unable to allocate a mesh compressor")
    try:
        capacity = api.libdeflate_gzip_compress_bound(encoder, len(mesh))
        output = ctypes.create_string_buffer(capacity)
        written = api.libdeflate_gzip_compress(encoder, mesh, len(mesh), output, capacity)
        if 0 < written < len(original):
            compressed = output.raw[:written]
            if gzip.decompress(compressed) != mesh:
                raise ValueError(f"Mesh did not round-trip: {path}")
            path.write_bytes(prefix + compressed)
    finally:
        api.libdeflate_free_compressor(encoder)


def optimize_references(directory):
    # The first pass optimizes ordinary source meshes. Reference commands and
    # per-cut halo packs are only available after concentration into families.
    files = list(directory.rglob("*.bin")) + list(directory.rglob("*.pack"))
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(lambda p: compact(p, references_only=True), files))


if __name__ == "__main__":
    directory = Path(sys.argv[1])
    if "--references" in sys.argv[2:]:
        optimize_references(directory)
    else:
        with ThreadPoolExecutor(max_workers=4) as pool:
            list(pool.map(compact, directory.rglob("*.bin")))
