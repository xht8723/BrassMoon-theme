"use strict";
window.ApogeeOverlay = (() => {
  const design = window.APOGEE_DESIGN;
  let terrainLayer;
  const heightFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

  function coords({ latitude, longitude }) {
    return `${Math.abs(latitude).toFixed(4)}° ${latitude >= 0 ? "N" : "S"} · ${Math.abs(longitude).toFixed(4)}° ${longitude >= 0 ? "E" : "W"}`;
  }

  function profile(view, span, x, y, width, height) {
    const heights = view.profile.map(([, elevation]) => elevation);
    const min = Math.min(...heights);
    const range = Math.max(...heights) - min || 1;
    const ordinate = (elevation) => height - (elevation - min) / range * height;
    const points = view.profile.map(([fraction, elevation]) =>
      `${(fraction * width).toFixed(2)},${ordinate(elevation).toFixed(2)}`).join(" ");
    const station = design.anchor[0] / design.canvas[0];
    const target = view.profile.reduce((nearest, sample) =>
      Math.abs(sample[0] - station) < Math.abs(nearest[0] - station) ? sample : nearest);
    const tx = target[0] * width;
    const ty = ordinate(target[1]);
    return `<g class="profile" transform="translate(${x} ${y})">
      <text class="fine-label" y="-4">W—E SECTION</text>
      <text class="fine-label" x="${width}" y="-4" text-anchor="end">${span / 1000} KM</text>
      <path class="profile-fill" d="M0,${height} L${points} L${width},${height} Z"/>
      <polyline class="profile-edge" points="${points}"/>
      <path class="profile-baseline" d="M0 ${height + 1}H${width}"/>
      <path class="profile-station" d="M${tx} -1V${height + 2}"/>
      <circle cx="${tx}" cy="${ty}" r="1.1" fill="var(--accent)"/>
    </g>`;
  }

  function furniture(site, state, layout, portrait, mapScale) {
    const [w, h] = layout.canvas;
    const margin = portrait ? 15 : 22;
    const footer = h - (portrait ? 73 : 42);
    const sectionWidth = portrait ? 106 : 136;
    const rulerWidth = 1000 * design.canvas[0] / state.width * mapScale;
    const scaleX = portrait ? margin : 211;
    const scaleY = portrait ? footer + 51 : footer + 24;
    return `<g class="furniture">
      <path class="hairline" d="M${margin} 31H${w - margin} M${margin} ${footer}H${w - margin}"/>
      <g transform="translate(${margin} 11)" class="brand-mark">
        <path d="M0 9 5.2 0l5.2 9 M3.5 9l1.7-3 1.7 3"/>
      </g>
      <text class="wordmark" x="${margin + 15}" y="19.7">APOGEE</text>
      <g transform="translate(${w - margin} 50)" class="compass">
        <path d="M-2.4 3.5 0 -3l2.4 6.5L0 2Z"/><text text-anchor="middle" y="10">N</text>
      </g>
      <g transform="translate(${margin} ${footer + 11})">
        <text class="fine-label coordinate-heading">TARGET COORDINATES</text>
        <text class="coordinate" y="${portrait ? 14 : 11}">${coords(site.target)}</text>
      </g>
      <g transform="translate(${scaleX} ${scaleY})">
        <path class="scale-line" d="M0 -2v2H${rulerWidth}v-2M${rulerWidth / 2} 0v-1.2"/>
        <text class="fine-label" x="${rulerWidth + 4}" y="1">1 KM</text>
        ${portrait ? "" : `<text class="fine-label" y="-13">${site.source.product}  /  ${state.interval} M</text>`}
      </g>
      ${profile(site.views[state.width], state.width, w - margin - sectionWidth, footer + 15, sectionWidth, portrait ? 18 : 12)}
    </g>`;
  }

  function annotations(site, state, layout, mapScale) {
    const view = site.views[state.width];
    const [x, y] = layout.anchor;
    const px = (sx) => x + (sx - design.anchor[0]) * mapScale;
    const py = (sy) => y + (sy - design.anchor[1]) * mapScale;
    const labels = view.labels.map(([sx, sy, angle, elevation]) =>
      `<text class="contour-label" transform="translate(${px(sx)} ${py(sy)}) rotate(${angle})" text-anchor="middle">${elevation}</text>`).join("");
    return `<g class="survey">${labels}</g>`;
  }

  function bearingRings() {
    const [inner, outer, far] = design.rings;
    const ticks = Array.from({ length: 32 }, (_, i) =>
      `<path d="M0 -${outer}v-${i % 8 === 0 ? 3.3 : i % 4 === 0 ? 1.8 : .7}" transform="rotate(${i * 11.25})"/>`).join("");
    return `<g class="survey">
      <g class="lock-ring motion-layer">
        <circle class="outer-ring" r="${far}"/><circle class="bearing" r="${outer}"/>
        <circle class="lock-sectors" r="${far}" pathLength="100"/>
        <g class="bearing-ticks">${ticks}</g>
      </g>
      <circle class="inner-ring" r="${inner}"/>
    </g>`;
  }

  function instruments(site, state, layout, mapScale, portrait) {
    const [w, h] = layout.canvas;
    const [cx, cy] = layout.anchor;
    const kilometre = 1000 * design.canvas[0] * mapScale / state.width;
    const panel = layout.panel;
    const bottom = h - (portrait ? 73 : 42);
    const sights = site.views[state.width].samples.map(([sx, sy, elevation], i) => {
      const x = cx + (sx - design.anchor[0]) * mapScale;
      const y = cy + (sy - design.anchor[1]) * mapScale;
      if (x < 12 || x > w - 12 || y < 45 || y > bottom - 9) return "";
      const besidePanel = y > panel.top - 8 && y < panel.top + panel.height + 12;
      if (besidePanel && Math.abs(x - cx) < panel.width / 2 + 8) return "";

      const bearing = (Math.atan2(x - cx, cy - y) * 180 / Math.PI + 360) % 360;
      const range = (Math.hypot(x - cx, y - cy) / kilometre).toFixed(1);
      const direction = String(Math.round(bearing) % 360).padStart(3, "0");
      const readout = `${direction}° / ${range} km`;
      const nearPanel = besidePanel && Math.abs(x - cx) < panel.width / 2 + 55;
      const side = nearPanel ? Math.sign(x - cx) : x < w - 59 ? 1 : -1;
      const labelEnd = x + side * 53;
      const labeled = [0, 2, 5, 6, 8, 12].includes(i) && labelEnd > 5 && labelEnd < w - 5;
      const bracket = `<g class="scan-bracket motion-layer">
        <path class="sight-body" d="M-5 -3h2.7 M-5 -3v6h2.7 M5 -3H2.3 M5 -3v6H2.3"/>
        <path class="sight-blade" d="M-1.9 0h3.8 M0 -1.9v3.8"/></g>`;
      const triangle = `<path class="sight-body" d="M0 -4.6 4.6 3.4h-9.2Z"/>
        <path class="sight-beacon motion-layer" d="M0 -1.6 1.5 1.1h-3Z"/>
        <path class="sight-leader" transform="scale(${side} 1)" d="M4.7 .3 10 -5h4"/>
        <g transform="translate(${side * 16} -4)" text-anchor="${side === 1 ? "start" : "end"}">
          <text class="sample-label">${heightFormat.format(elevation)} m</text>
          <text class="sample-vector" y="5.6">${readout}</text>
        </g>`;
      return `<g class="survey-point" transform="translate(${x} ${y})"
        style="--marker-delay:${-1.71 * i}s; --scan-period:${2.37 + (i * 7 % 13) * .13}s;
          --flicker-period:${76 + (i * 11 % 31)}ms; --scan-side:${i % 2 ? -1 : 1}">
        <title>${heightFormat.format(elevation)} m · ${readout} from ${site.feature} (grid bearing)</title>
        ${labeled ? triangle : bracket}
      </g>`;
    }).join("");

    // The two range marks sit on the actual west–east section drawn in the footer.
    const gates = [-1, 1].map((side) => {
      const room = side < 0 ? cx : w - cx;
      const distance = Math.max(1, Math.floor((room - 18) * .71 / kilometre));
      const x = cx + side * distance * kilometre;
      if (x < 14 || x > w - 14) return "";
      return `<g class="section-gate" transform="translate(${x} ${cy})" style="--marker-delay:${side < 0 ? -2 : -7}s">
        <path class="gate-rule" d="M-10 0h20 M-9 -1v2 M-4.5 0v1.5 M0 -2.6v5.2 M4.5 0v1.5 M9 -1v2"/>
        <path class="gate-cursor motion-layer" d="M-1 -3.2h2L0 -1.6Z"/>
        <text class="gate-label" y="${portrait && side > 0 ? -6.5 : 7.3}" text-anchor="middle">${distance} KM ${side < 0 ? "W" : "E"}</text>
      </g>`;
    }).join("");
    return `<g class="survey instruments">${gates}${sights}</g>`;
  }

  function target(site, layout) {
    const [x, y] = layout.anchor;
    const tip = layout.panel.top + layout.panel.height + 3;
    return `<g class="target">
      <path class="target-line" d="M${x} ${tip}V${y - 8}"/>
      <path class="target-cue" d="M${x - 1.8} ${tip + 5}l1.8 2 1.8-2"/>
      <g class="reticle" transform="translate(${x} ${y})">
        ${bearingRings()}
        <path class="target-cross lock-x motion-layer" d="M-13 0h3.2 M9.8 0H13"/>
        <path class="target-cross lock-y motion-layer" d="M0 -13v3.2 M0 9.8V13"/>
        <g>
          <path class="target-diamond" d="M0 -8.3 5.9 0 0 6.1 -5.9 0Z"/>
          <path class="target-facet" d="M0 -8.3 5.9 0 2.4 -.9Z"/>
          <path class="target-seam" d="M-5.9 0 -2.1 .9 0 6.1"/>
          <path class="target-core" d="M0 -2.1 1.8 0 0 1.8 -1.8 0Z"/>
        </g>
        <g class="station-label" transform="translate(14 14)">
          <path d="M-7 -7 0 0h5"/>
          <text x="8" y="1.3">${site.feature}</text>
          <text class="station-height" x="8" y="7.3">${heightFormat.format(site.target.elevation)} M  /  ${site.source.verticalLabel}</text>
        </g>
      </g>
    </g>`;
  }

  function loginForm(layout) {
    const { top, width, height, chamfer: c } = layout.panel;
    const outline = `M${c} .3H${width - .3}V${height - c}L${width - c} ${height}H${width / 2 + 3}l-3 3-3-3H.3V${c}Z`;
    const form = document.createElement("form");
    form.className = "login";
    form.style.setProperty("--panel-left", layout.anchor[0] - width / 2);
    form.style.setProperty("--panel-top", top);
    form.style.setProperty("--panel-width", width);
    form.style.setProperty("--panel-height", height);
    form.style.setProperty("--target-offset", layout.anchor[1] - top);
    form.setAttribute("aria-label", "Sign in");
    form.autocomplete = "off";
    form.innerHTML = `
      <svg class="form-frame" viewBox="0 0 ${width} ${height + 3}" aria-hidden="true">
        <path d="${outline}"/>
        <path class="corner-ink" d="M.3 ${c + 9}V${c}L${c} .3h12"/>
      </svg>
      <svg class="panel-orbit" viewBox="-11 -10 ${width + 22} ${height + 22}" aria-hidden="true">
        <defs>
          <path id="panel-rail" pathLength="100" d="M0 -7 H${width + 2}l6 6 V${height - 1}l-7 7 H-1l-7 -7 V1Z"/>
          <clipPath id="rail-sections">
            <rect x="-10" y="-9" width="${width * .32}" height="${height * .32}"/>
            <rect x="${width * .60}" y="-9" width="${width * .40 + 10}" height="${height * .20}"/>
            <rect x="${width * .77}" y="${height * .69}" width="${width * .23 + 10}" height="${height * .31 + 9}"/>
            <rect x="-10" y="${height * .82}" width="${width * .44}" height="${height * .18 + 9}"/>
          </clipPath>
        </defs>
        <g clip-path="url(#rail-sections)">
          <use class="panel-rail" href="#panel-rail"/>
          <use class="panel-trace motion-layer" href="#panel-rail"/>
        </g>
      </svg>
      <div class="login-meta">
        <label for="username">LOCAL ACCOUNT</label>
        <span class="session-name"></span>
        <button class="change-account" type="button" hidden>Change account</button>
      </div>
      <input class="account-name" id="username" type="text" placeholder="Username"
        autocapitalize="none" spellcheck="false" disabled>
      <label class="prompt-label" for="response" hidden></label>
      <div class="key-row">
        <div class="login-field">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.8 7V5a3.2 3.2 0 0 1 6.4 0v2 M3 7h10v7H3z M8 9.7v1.8"/></svg>
          <input class="prompt-response" id="response" type="password" autocapitalize="none" spellcheck="false" disabled>
        </div>
        <button class="submit" type="submit" aria-label="Continue" disabled><svg viewBox="0 0 18 14" aria-hidden="true"><path d="M2 7h13m-5-5 5 5-5 5"/></svg></button>
      </div>
      <div class="login-message" role="status" aria-atomic="true"></div>
      <div class="authorized-view" hidden>
        <div class="authorized-title" role="status">Authorized</div>
        <pre class="session-log" aria-hidden="true"></pre>
      </div>`;
    return form;
  }

  function stage(site, state, portraitHeight = 0) {
    const portrait = Boolean(portraitHeight);
    const mobile = design.portrait;
    const layout = portrait ? {
      canvas: [mobile.width, portraitHeight],
      anchor: [mobile.width / 2, portraitHeight * mobile.targetFraction],
      panel: { ...mobile.panel, top: Math.round(portraitHeight * .19) }
    } : design;
    const [w, h] = layout.canvas;
    const bottom = h - (portrait ? 73 : 42);
    const mapScale = portrait ? Math.max(1.25, (bottom - layout.anchor[1]) / (design.canvas[1] - design.anchor[1])) : 1;
    const dx = layout.anchor[0] - design.anchor[0] * mapScale;
    const dy = layout.anchor[1] - design.anchor[1] * mapScale;
    const element = document.createElement("div");
    element.className = "stage";
    element.style.setProperty("--canvas-width", w);
    element.style.setProperty("--canvas-height", h);
    const scene = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    scene.setAttribute("class", "scene");
    scene.setAttribute("viewBox", `0 0 ${w} ${h}`);
    scene.setAttribute("role", "img");
    scene.setAttribute("aria-label", `${site.name} terrain anchored at ${site.feature}, ${heightFormat.format(site.target.elevation)} metres relative to the ${site.source.verticalDatum}`);
    scene.innerHTML = `<defs>
      <linearGradient id="map-ends" x2="0" y2="1" gradientUnits="objectBoundingBox">
        <stop stop-color="white" stop-opacity=".04"/><stop offset=".16" stop-color="white" stop-opacity=".9"/>
        <stop offset=".79" stop-color="white"/><stop offset="1" stop-color="white" stop-opacity=".05"/>
      </linearGradient>
      <mask id="map-ink" maskUnits="userSpaceOnUse" x="0" y="30" width="${w}" height="${bottom - 30}">
        <rect x="0" y="30" width="${w}" height="${bottom - 30}" fill="url(#map-ends)"/>
      </mask>
    </defs>
    <g class="map-surface" mask="url(#map-ink)">
      ${annotations(site, state, layout, mapScale)}
    </g>
    ${instruments(site, state, layout, mapScale, portrait)}
    ${target(site, layout)}${furniture(site, state, layout, portrait, mapScale)}`;
    element.append(scene, loginForm(layout));
    const surface = scene.querySelector(".map-surface");
    let player;
    let failed = false;

    function stopVideo() {
      player?.dispose();
      player = null;
    }

    function showSVG() {
      if (!terrainLayer) {
        terrainLayer = document.createElementNS(scene.namespaceURI, "g");
        terrainLayer.innerHTML = window.ApogeeTycho.terrain;
      }
      if (terrainLayer.parentNode !== surface) {
        terrainLayer.setAttribute("transform", `translate(${dx} ${dy}) scale(${mapScale})`);
        surface.prepend(terrainLayer);
      }
    }

    function showTerrain(motion) {
      if (portrait || failed) {
        showSVG();
        return;
      }
      if (!player) {
        terrainLayer?.remove();
        player = window.ApogeeTerrainVideo(element, scene, () => {
          failed = true;
          stopVideo();
          showSVG();
        });
      }
      player.setMotion(motion);
    }

    return { element, showTerrain, stopVideo };
  }

  return { stage, coords };
})();
