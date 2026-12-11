"use strict";

window.ApogeeVoronoi = (() => {
  const design = window.APOGEE_DESIGN;
  const [width, height] = design.canvas;
  const [anchorX, anchorY] = design.anchor;
  const pad = design.colorPadding;
  const fieldWidth = width + 2 * pad;
  const fieldHeight = height + 2 * pad;
  const unitsPerMetre = width / design.baseWidthMetres;
  const columns = Math.ceil(fieldWidth * 2 / 3);
  const rows = Math.ceil(fieldHeight * 2 / 3);
  const goldRGB = parseRGB(design.colors.gold);
  const redRGB = parseRGB(design.colors.red);

  function parseRGB(hex) {
    return [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
  }

  const random = window.apogeeRandom;

  function smoothstep(value) {
    const t = Math.min(1, Math.max(0, value));
    return t * t * (3 - 2 * t);
  }

  function sites(state, spacing, x0, y0, x1, y1) {
    const firstX = Math.floor(x0 / spacing) - 4;
    const firstY = Math.floor(y0 / spacing) - 4;
    const countX = Math.floor(x1 / spacing) - firstX + 5;
    const countY = Math.floor(y1 / spacing) - firstY + 5;
    const seeds = Array.from({ length: countY }, (_, row) =>
      Array.from({ length: countX }, (_, column) => {
        const x = firstX + column;
        const y = firstY + row;
        const red = random(x, y, state.seed + 31) < state.redShare / 100;
        return {
          x: spacing * (x + 0.14 + 0.72 * random(x, y, state.seed)),
          y: spacing * (y + 0.14 + 0.72 * random(x, y, state.seed + 11)),
          active: random(x, y, state.seed + 19) < state.coverage / 100,
          hue: red ? (random(x, y, state.seed + 41) < state.mixedShare / 100 ? "mixed" : "red") : "gold",
          radius: state.falloff * unitsPerMetre * (0.82 + 0.36 * random(x, y, state.seed + 59))
        };
      }));
    return { firstX, firstY, seeds };
  }

  function field(state) {
    const zoom = design.baseWidthMetres / state.width;
    const x0 = anchorX - (anchorX + pad) / zoom;
    const y0 = anchorY - (anchorY + pad) / zoom;
    const spacing = state.cellSize * unitsPerMetre;
    const { firstX, firstY, seeds } = sites(state, spacing, x0, y0, x0 + fieldWidth / zoom, y0 + fieldHeight / zoom);
    const phase = random(0, 0, state.seed + 73) * 2 * Math.PI;
    const canvas = document.createElement("canvas");
    canvas.width = columns;
    canvas.height = rows;
    const ctx = canvas.getContext("2d");
    const image = ctx.createImageData(columns, rows);
    const pixels = image.data;

    if (state.coverage > 0 && (state.gold > 0 || state.red > 0)) {
      for (let row = 0; row < rows; row++) {
        const worldY = y0 + (row + 0.5) * fieldHeight / (rows * zoom);
        for (let col = 0; col < columns; col++) {
          const worldX = x0 + (col + 0.5) * fieldWidth / (columns * zoom);
          const x = worldX + spacing * (0.19 * Math.sin(worldY / spacing * 1.7 + phase)
            + 0.08 * Math.sin((worldX + worldY) / spacing * 3.6 + phase));
          const y = worldY + spacing * (0.17 * Math.sin(worldX / spacing * 1.8 - phase)
            + 0.07 * Math.sin((worldX - worldY) / spacing * 4.2 - phase));
          const cx = Math.floor(x / spacing) - firstX;
          const cy = Math.floor(y / spacing) - firstY;
          let nearest;
          let first = Infinity;
          let second = Infinity;
          for (let dy = -2; dy <= 2; dy++) {
            const seedRow = seeds[cy + dy];
            for (let dx = -2; dx <= 2; dx++) {
              const seed = seedRow[cx + dx];
              const distance = (seed.x - x) ** 2 + (seed.y - y) ** 2;
              if (distance < first) {
                second = first;
                first = distance;
                nearest = seed;
              } else if (distance < second) {
                second = distance;
              }
            }
          }
          if (!nearest.active) continue;
          const d1 = Math.sqrt(first);
          const radius = d1 / nearest.radius;
          if (radius >= 1) continue;
          const edgeGap = Math.sqrt(second) - d1;
          // Distance to the nearest seed sets the falloff. The second
          // distance tapers both sides as they approach a Voronoi boundary.
          const opacity = smoothstep(1 - radius) * smoothstep(edgeGap / (spacing * 0.32));
          const redShare = nearest.hue === "mixed" ? smoothstep((radius - 0.18) / 0.51) : Number(nearest.hue === "red");
          const gold = (1 - redShare) * state.gold / 100;
          const red = redShare * state.red / 100;
          const strength = gold + red;
          if (strength === 0) continue;
          const at = (row * columns + col) * 4;
          for (let channel = 0; channel < 3; channel++) {
            pixels[at + channel] = (gold * goldRGB[channel] + red * redRGB[channel]) / strength;
          }
          pixels[at + 3] = 255 * opacity * strength;
        }
      }
    }

    ctx.putImageData(image, 0, 0);
    return canvas.toDataURL();
  }

  return { field };
})();
