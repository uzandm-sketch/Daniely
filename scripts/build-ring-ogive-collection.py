"""Fit the ogive to the three collection heads whose master differs from the plain solitaire."""
import argparse
import gzip
import json
from pathlib import Path
import runpy

root = Path(__file__).resolve().parents[1]
g = runpy.run_path(str(root / "scripts/build-solitaire-ogives.py"))
cli = argparse.ArgumentParser(description=__doc__)
cli.add_argument("--native", type=Path, help="Export reference geometry for studio photography")
cli.add_argument("--old", type=Path, default=root / "public/models/solitaires-v1")
args = cli.parse_args()
for cut in ["round", "oval", "heart"]:
    for weight in g["WEIGHTS"]:
        source = (args.old / cut / f"{weight}.bin").read_bytes()
        patch, finished, report = g["graft"](cut, weight, *g["unpack"](source), native_dimensions=True, dress_shoulder=True)
        folder = root / "public/models/solitaire-ogive-v1" / ("collection-" + cut)
        folder.mkdir(exist_ok=True, parents=True)
        (folder / f"{weight}.ogv").write_bytes(gzip.compress(patch, 9, mtime=0))
        if args.native:
            export = args.native / cut
            export.mkdir(exist_ok=True, parents=True)
            (export / f"{weight}.bin").write_bytes(finished)
            (export / f"{weight}.json").write_text(json.dumps(report))
        print(cut, weight, len(patch), flush=True)
