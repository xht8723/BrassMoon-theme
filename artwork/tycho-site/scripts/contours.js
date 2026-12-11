"use strict";

window.ApogeeContours = (() => {
  const { anchor, canvas, colorPadding, baseWidthMetres, indexIntervalMetres } = window.APOGEE_DESIGN;
  const [anchorX, anchorY] = anchor;
  const [width, height] = canvas;
  const radius = Math.hypot(Math.max(anchorX, width - anchorX), Math.max(anchorY, height - anchorY));

  // Bake the soft wave once. Wrapped angular noise keeps the front continuous
  // where the angle crosses zero, while neighboring slopes advance differently.
  function pulseTexture(seed) {
    const canvas = document.createElement("canvas");
    const size = 512;
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    const image = ctx.createImageData(size, size);
    const knots = count => Array.from({ length: count }, (_, i) => window.apogeeRandom(i, count, seed) * 2 - 1);
    const ridges = knots(8);
    const ripples = knots(19);
    function noise(turn, values) {
      const pos = (turn % 1 + 1) % 1 * values.length;
      const cell = Math.floor(pos);
      const f = pos - cell;
      const t = f * f * (3 - 2 * f);
      return values[cell % values.length] * (1 - t) + values[(cell + 1) % values.length] * t;
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = (2 * x + 1) / size - 1;
        const dy = (2 * y + 1) / size - 1;
        const turn = Math.atan2(dy, dx) / (2 * Math.PI);
        const ripple = noise(turn, ripples);
        const crest = .61 + .16 * noise(turn, ridges) + .052 * ripple;
        const d = (Math.hypot(dx, dy) - crest) / (.115 + .018 * ripple);
        const alpha = Math.round(164 * Math.exp(-d * d));
        if (!alpha) continue;
        const i = (y * size + x) * 4;
        image.data[i] = 240;
        image.data[i + 1] = 229;
        image.data[i + 2] = 203;
        image.data[i + 3] = alpha;
      }
    }
    ctx.putImageData(image, 0, 0);
    return canvas.toDataURL();
  }

  function markup(site, state) {
    const zoom = baseWidthMetres / state.width;
    const transform = `translate(${anchorX} ${anchorY}) scale(${zoom}) translate(${-anchorX} ${-anchorY})`;
    const paths = site.levels.map(([elevation, path]) =>
      `<path class="${elevation % indexIntervalMetres === 0 ? "index" : "contour"}" data-elevation="${elevation}" d="${path}"/>`).join("");
    const colorImage = `href="assets/terrain/tycho-color.png" x="${-colorPadding}" y="${-colorPadding}"
      width="${width + 2 * colorPadding}" height="${height + 2 * colorPadding}"`;
    const terrain = `<g class="terrain" style="--zoom:${zoom}">
      <defs>
        <g id="contour-geometry" class="contour-geometry" transform="${transform}">${paths}</g>
        <mask id="contour-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}" style="mask-type:alpha">
          <use class="contour-mask-paths" href="#contour-geometry"/>
        </mask>
      </defs>
      <use href="#contour-geometry"/>
      <g mask="url(#contour-mask)" aria-hidden="true">
        <g transform="translate(${anchorX} ${anchorY})">
          <image class="summit-breath motion-layer" href="assets/terrain/tycho-pulse.png" x="${-radius}" y="${-radius}" width="${2 * radius}" height="${2 * radius}"/>
        </g>
      </g>
      <g class="color-base motion-layer" mask="url(#contour-mask)" aria-hidden="true">
        <image ${colorImage}/>
      </g>
      <g class="color-shift motion-layer" mask="url(#contour-mask)" aria-hidden="true">
        <image ${colorImage} transform="translate(13 -8)"/>
      </g>
    </g>`;
    return { terrain, pulse: pulseTexture(state.seed), color: window.ApogeeVoronoi.field(state) };
  }

  return { markup };
})();
