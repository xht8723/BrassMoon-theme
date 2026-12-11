"use strict";

// SVG units throughout. Regenerate terrain if the canvas, anchor, or base
// scale changes. The extraction script reads this same configuration.
window.APOGEE_DESIGN = {
  "canvas": [540, 360],
  "anchor": [386, 244],
  "panel": { "top": 88, "width": 132, "height": 82, "chamfer": 4 },
  "portrait": { "width": 300, "minHeight": 424, "maxHeight": 700, "targetFraction": 0.56, "panel": { "width": 208, "height": 105, "chamfer": 4 } },
  "rings": [15, 30, 58],
  "colorPadding": 16,
  "baseWidthMetres": 12000,
  "indexIntervalMetres": 100,
  "defaults": {
    "width": 18000,
    "interval": 50,
    "gold": 62,
    "red": 40,
    "coverage": 51,
    "cellSize": 3000,
    "falloff": 2000,
    "redShare": 50,
    "mixedShare": 52,
    "seed": 1457
  },
  "weights": { "contour": 0.22, "index": 0.43, "guide": 0.36 },
  "colors": {
    "void": "#000000",
    "contour": "#87857C",
    "gold": "#C8A666",
    "red": "#BA5C4B",
    "reticle": "#BFA166",
    "active": "#E7CB90"
  }
};
