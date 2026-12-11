"use strict";
const root = document.querySelector("#greeter");
const design = window.APOGEE_DESIGN;
const site = window.ApogeeTycho.site;
const overlay = window.ApogeeOverlay;
for (const [name, value] of Object.entries(design.colors)) root.style.setProperty(`--color-${name}`, value);
for (const [name, value] of Object.entries(design.weights)) root.style.setProperty(`--weight-${name}`, value);
const stage = overlay.stage(site, design.defaults).element;
const scene = stage.querySelector(".scene");
root.firstElementChild.append(stage);
const transition = window.ApogeeTransitions(root, { matches: false }, () => {}, () => {});
const schedule = window.setTimeout;
let lockAt;
window.setTimeout = (_, delay) => { lockAt = delay; };
scene.pauseAnimations();
scene.setCurrentTime(0);
transition.mount(stage, true);
window.setTimeout = schedule;
const loopAt = 3;
const loopSeconds = 25.6;
const lockSeconds = 6.4;
const openingAt = lockAt / 1000 + .18;
const readyAt = openingAt + .26;
if (readyAt >= loopAt) throw new Error("The opening extends into the loop");
const coordinate = scene.querySelector(".coordinate");
const heading = scene.querySelector(".coordinate-heading");
const terrainClip = [...scene.querySelectorAll("#scan-fronts animate")].map((animation, i) => {
  return {
    // The original deterministic reveal uses the same seed for timing and its outlines.
    start: 160 + 360 * window.apogeeRandom(0, 0, 901 + i * 71),
    duration: Number.parseFloat(animation.getAttribute("dur")),
    fractions: animation.getAttribute("keyTimes").split(";").map(Number),
    paths: animation.getAttribute("values").split(";").map(value => value.match(/-?\d+(?:\.\d+)?/g).map(Number))
  };
});
function vectorFrame(seconds, still = false) {
  const ms = seconds * 1000;
  root.dataset.phase = ms < lockAt && !still ? "mapping" : "ready";
  scene.setCurrentTime(seconds);
  for (const animation of scene.getAnimations({ subtree: true })) {
    let time = ms;
    if (["range-trace", "signal-burst", "bracket-scan", "phosphor-flicker"].includes(animation.animationName)) {
      const duration = animation.effect.getTiming().duration;
      // Fit complete cycles into the seamless section, keeping the closest period.
      const cycles = Math.round(loopSeconds * 1000 / duration);
      time = loopAt * 1000 + (ms - loopAt * 1000) * duration * cycles / (loopSeconds * 1000);
      if (still) animation.cancel();
    }
    if (!still) {
      animation.pause();
      animation.currentTime = time;
    }
  }
  const clock = ms < lockAt ? 0 : ms < openingAt * 1000 ? (ms - lockAt) * 5 : 900 + ms - openingAt * 1000;
  const progress = clock / (lockSeconds * 1000) % 1;
  const searching = ms >= lockAt && !still && (progress < .51 || progress > .76);
  let position = site.target;
  if (searching) {
    const spread = .04 * (progress < .51 ? 1 - progress / .51 : (progress - .76) / .24);
    const sampleCount = Math.floor((seconds - loopAt + loopSeconds) * 10 + 1e-6) % 256;
    position = {
      latitude: position.latitude + (2 * window.apogeeRandom(sampleCount, 0, 637) - 1) * spread,
      longitude: position.longitude + (2 * window.apogeeRandom(sampleCount, 1, 637) - 1) * spread
    };
  }
  heading.textContent = searching ? "COORDINATE SCAN" : "TARGET COORDINATES";
  coordinate.textContent = overlay.coords(position);
  // Commit style before requesting this frame's snapshot.
  scene.getBoundingClientRect();
}
window.bake = { vectorFrame, terrainClip, lockAt: lockAt / 1000, openingAt, readyAt, loopAt, loopSeconds };
