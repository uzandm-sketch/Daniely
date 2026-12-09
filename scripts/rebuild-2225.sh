#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
tmp="$(mktemp -d)"
export OPENBLAS_NUM_THREADS=1 PYTHONDONTWRITEBYTECODE=1
cp public/models/paired-jewellery-v1.bin "$tmp/old.bin"
python3 scripts/build-bezel-pendants.py
python3 scripts/paired-bezel-heads.py --out "$tmp/heads/bezel"
python3 scripts/paired-jewellery-fittings.py --heads "$tmp/heads" --out "$tmp/models" --styles bezel
python3 scripts/paired-review/geometry.py "$tmp/models" "$tmp/new.bin" --available
python3 scripts/merge-paired-bezels.py "$tmp/new.bin"
node --import tsx scripts/render-2225-covers.mjs
node --import tsx scripts/check-2225.mjs "$tmp/old.bin"
