"use strict";

window.ApogeeTransitions = function (root, reducedMotion, onPhase, launchSession) {
  const svg = "http://www.w3.org/2000/svg";
  let timer;
  let stage;
  const phase = () => root.dataset.phase;

  function change(next) {
    clearTimeout(timer);
    root.dataset.phase = next;
    stage.querySelector(".login").inert = ["mapping", "locking", "opening"].includes(next);
    onPhase(next);
  }

  function ready() {
    stage.querySelector(".authorized-view").hidden = true;
    setLockSpeed(1);
    clearScan();
    change("ready");
  }

  function clearScan() {
    stage.querySelector(".map-surface").removeAttribute("clip-path");
    stage.querySelector(".terrain-media")?.style.removeProperty("clip-path");
    stage.querySelector("#scan-fronts")?.remove();
    stage.querySelector("#media-scan-fronts")?.remove();
  }

  function setLockSpeed(rate) {
    for (const animation of stage.querySelector(".reticle").getAnimations({subtree: true})) {
      if (["ring-acquire", "cross-acquire-x", "cross-acquire-y"].includes(animation.animationName)) {
        animation.updatePlaybackRate(rate);
      }
    }
  }

  // Sample each wave around the scanner. Several frozen outlines are enough
  // for SVG to interpolate the moving edge without a per-frame noise filter.
  function scanFront(point, index, radius) {
    const random = (a, b) => window.apogeeRandom(a, b, 901 + index * 71);
    const count = 72;
    const start = 160 + 360 * random(0, 0);
    const duration = 1040 + 750 * random(1, 0);
    const fractions = [0, .23, .57, .81, 1];
    const sizes = [0, .08 + .23 * random(2, 0), .39 + .22 * random(3, 0), .72 + .10 * random(4, 0), 1];
    function noise(u, cells, layer) {
      const cell = u * cells;
      const left = Math.floor(cell);
      const t = cell - left;
      const blend = t * t * (3 - 2 * t);
      return (1 - blend) * random(left % cells, layer) + blend * random((left + 1) % cells, layer);
    }
    const radii = sizes.map((size, k) => Array.from({length: count}, (_, i) => {
      const u = i / count;
      const shape = .70 + .36 * noise(u, 7, 1) + .22 * noise(u, 18, 2 + k) + .10 * random(i, 8);
      return radius * size * (k === sizes.length - 1 ? 1.01 + .20 * shape : shape);
    }));
    const outlines = radii.map(row => row.map((r, i) => {
      const angle = i * 2 * Math.PI / count;
      return `${i ? "L" : "M"}${(point.e + r * Math.cos(angle)).toFixed(2)},${(point.f + r * Math.sin(angle)).toFixed(2)}`;
    }).join("") + "Z");
    const path = document.createElementNS(svg, "path");
    path.innerHTML = `<animate attributeName="d" values="${outlines.join(";")}"
      keyTimes="${fractions.join(";")}" dur="${duration}ms" begin="indefinite" fill="freeze"/>`;
    function arrival(x, y) {
      const distance = Math.hypot(x - point.e, y - point.f);
      const ray = (Math.round(Math.atan2(y - point.f, x - point.e) * count / (2 * Math.PI)) + count) % count;
      for (let k = 1; k < radii.length; k++) {
        if (distance <= radii[k][ray]) {
          const t = (distance - radii[k - 1][ray]) / (radii[k][ray] - radii[k - 1][ray]);
          return start + duration * (fractions[k - 1] + t * (fractions[k] - fractions[k - 1]));
        }
      }
      return Infinity;
    }
    return {path, start, duration, arrival};
  }

  function reveal() {
    const scene = stage.querySelector(".scene");
    const {width, height} = scene.viewBox.baseVal;
    const seeds = Array.from(stage.querySelectorAll(".scan-bracket"), mark =>
      mark.parentNode.transform.baseVal.getItem(0).matrix);
    if (!seeds.length) seeds.push({e: width / 2, f: height / 2});
    const nearest = (x, y) => Math.min(...seeds.map(p => Math.hypot(x - p.e, y - p.f)));
    // Bound the distance to the nearest scanner across the whole surface.
    let radius = 0;
    for (let y = 0; y <= 8; y++) {
      for (let x = 0; x <= 8; x++) radius = Math.max(radius, nearest(width*x/8, height*y/8));
    }
    radius += Math.hypot(width, height) / 16;
    const clip = document.createElementNS(svg, "clipPath");
    clip.id = "scan-fronts";
    const fronts = seeds.map((point, i) => scanFront(point, i, radius));
    for (const front of fronts) clip.append(front.path);
    const defs = scene.querySelector("defs");
    defs.append(clip);
    stage.querySelector(".map-surface").setAttribute("clip-path", "url(#scan-fronts)");
    const media = stage.querySelector(".terrain-media");
    const mediaFronts = [];
    if (media) {
      const mediaClip = document.createElementNS(svg, "clipPath");
      mediaClip.id = "media-scan-fronts";
      mediaClip.setAttribute("clipPathUnits", "objectBoundingBox");
      for (const { path, start } of fronts) {
        const scaled = path.cloneNode(true);
        scaled.setAttribute("transform", `scale(${1 / width} ${1 / height})`);
        mediaClip.append(scaled);
        mediaFronts.push({ path: scaled, start });
      }
      defs.append(mediaClip);
      media.style.clipPath = "url(#media-scan-fronts)";
    }
    for (const mark of stage.querySelectorAll(".survey-point:has(.sight-beacon)")) {
      const p = mark.transform.baseVal.getItem(0).matrix;
      mark.style.setProperty("--spawn-delay", `${Math.min(...fronts.map(f => f.arrival(p.e, p.f)))}ms`);
    }
    change("mapping");
    for (const front of [...fronts, ...mediaFronts]) front.path.firstElementChild.beginElementAt(front.start / 1000);
    timer = setTimeout(() => {
      clearScan();
      change("locking");
      setLockSpeed(5);
      timer = setTimeout(() => {
        setLockSpeed(1);
        change("opening");
        timer = setTimeout(ready, 260);
      }, 180);
    }, Math.max(...fronts.map(f => f.start + f.duration)));
  }

  function mount(element, intro) {
    stage = element;
    if (intro && !reducedMotion.matches) reveal();
    else ready();
  }

  function finish() {
    if (!["authorized", "leaving"].includes(phase())) return;
    change("launching");
    launchSession();
  }

  function authorize(username, sessionName) {
    if (phase() !== "ready") return;
    const bootLines = [
      "PAM       identity accepted",
      `USER      ${username}`,
      `SESSION   ${sessionName}`,
      "LIGHTDM   handing off display"
    ];
    const panel = stage.querySelector(".authorized-view");
    panel.hidden = false;
    change("authorized");
    const log = panel.querySelector(".session-log");
    if (reducedMotion.matches) {
      log.textContent = bootLines.at(-1);
      timer = setTimeout(finish, 450);
      return;
    }

    let count = 0;
    function print() {
      log.textContent = bootLines.slice(0, ++count).join("\n");
      if (count < bootLines.length) {
        timer = setTimeout(print, 195);
      } else {
        timer = setTimeout(() => {
          change("leaving");
          timer = setTimeout(finish, 380);
        }, 440);
      }
    }
    timer = setTimeout(print, 160);
  }

  function skip() {
    if (["mapping", "locking", "opening"].includes(phase())) ready();
    else finish();
  }
  return { mount, authorize, skip, ready };
};
