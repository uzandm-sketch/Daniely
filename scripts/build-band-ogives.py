"""Finish the free half of the shared and terminal claws of the atelier band."""
import gzip
import struct
import subprocess
from pathlib import Path

import numpy as np

source_path = "public/models/demi-tour/atelier.bin"
source = subprocess.check_output(["git","show","e25a72f892e70b1bbd4a364ef3989f2d7f68959d:"+source_path])
was_compressed = source[:2] == b'\x1f\x8b'
data = bytearray(gzip.decompress(source) if was_compressed else source)
assert data[:4] == b"ALV1"


def shape(part, xyz):
    angle = np.deg2rad([9.5, 66.5, -66.5][part])
    radial = np.array([np.sin(angle), 0, np.cos(angle)])
    tangent = np.array([np.cos(angle), 0, -np.sin(angle)])
    radius = np.hypot(xyz[:, 0], xyz[:, 2])
    side = np.where(xyz[:, 1] < 0, -1, 1)
    signed_y = np.abs(xyz[:, 1])
    along = xyz@tangent
    height = np.clip((radius-11.43)/.65, 0, 1)
    height = height*height*(3-2*height)
    # Below this polish line the two girdle bearings and the round stem stay as cast.
    # A shared cap narrows across both adjacent stones, projecting toward the centre
    # of their common chord. The two ends fold diagonally over the terminal stone.
    inside = np.clip((1.66-signed_y)/1.2, 0, 1)
    width = 1-height*(.12+.58*inside*inside)
    advance = height*(.20+.44*inside)
    dz = height*(.05+.06*inside)
    if part:
        sign = 1 if part==1 else -1
        toward = -sign*advance*.67
    else:
        toward = 0
    result = xyz+(along*(width-1)+toward)[:, None]*tangent + dz[:, None]*radial
    result[:, 1] -= side*advance*(.75 if part else 1)
    return result


pos = 4
for part in range(4):
    count, n = struct.unpack_from("<II", data, pos)
    pos += 8
    a = np.frombuffer(data, "<i2", count*6, pos).reshape(-1, 6)
    if part < 3:
        xyz = a[:,:3].astype(float)/2048
        selected = np.hypot(xyz[:,0],xyz[:,2]) > 11.43
        old = xyz[selected]
        transformed = shape(part, old)
        step = .0002
        jacobian = np.stack([(shape(part, old+v)-shape(part, old-v))/(2*step) for v in step*np.eye(3)],axis=2)
        normals = np.linalg.solve(jacobian.transpose(0,2,1), a[selected,3:,None].astype(float))[:,:,0]
        normals /= np.linalg.norm(normals,axis=1,keepdims=True)
        a[selected,:3] = np.rint(transformed*2048).astype(np.int16)
        a[selected,3:] = np.rint(normals*32760).astype(np.int16)
        print(part, int(selected.sum()), "upper section vertices")
    pos += 12*count + 2*n
out = gzip.compress(data, mtime=0) if was_compressed else data
Path(source_path).write_bytes(out)
