"""Measure the light probe from the polished prong of round solitaire No. 1."""
import base64
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates

root = Path(__file__).resolve().parents[1]
photos = root / "public/images/9434/100/studio"
luma = np.array([.213, .715, .072])

# The polished dome of the upper-left prong records the diffuser panels and
# black flags. Sample within its silhouette, excluding the stone and edge.
front = np.array(Image.open(photos / "yellow-front.webp").convert("RGB"), dtype=float)
size = 64
v, u = (np.mgrid[:size, :size] + .5) * (2 / size) - 1
edge = np.maximum(1, np.hypot(u, v))
x, y = 485.7 + 28.4 * u / edge, 463.4 + 28.4 * v / edge
probe = map_coordinates(front @ luma, [y, x], order=1).round().astype("uint8")
result = {"size": size, "probe": base64.b64encode(probe.tobytes()).decode("ascii")}
(root / "lib/orbit/demi-tour-light.json").write_text(json.dumps(result, separators=(",", ":")) + "\n")
