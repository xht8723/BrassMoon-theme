"use strict";

(() => {
  const design = window.APOGEE_DESIGN;
  const overlay = window.ApogeeOverlay;
  const site = window.ApogeeTycho?.site;
  const byId = (id) => document.getElementById(id);
  const root = byId("preview");
  const slot = byId("stage-slot");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const portrait = window.matchMedia("(max-width: 650px) and (max-aspect-ratio: 1/1)");
  let lastPortraitHeight;
  let scanTimer;
  const sequence = window.ApogeeTransitions(root, reducedMotion, phase => {
    syncCoordinateScan();
    if (phase === "desktop") syncLayout();
  });

  if (!site) {
    byId("viewer").innerHTML = '<p class="notice" role="alert">The local Tycho elevation asset is missing. See README.md to regenerate it.</p>';
    return;
  }

  for (const [token, color] of Object.entries(design.colors)) {
    root.style.setProperty(`--color-${token}`, color);
  }
  for (const [token, weight] of Object.entries(design.weights)) {
    root.style.setProperty(`--weight-${token}`, weight);
  }

  function syncCoordinateScan() {
    clearTimeout(scanTimer);
    const readout = slot.querySelector(".coordinate");
    if (!readout) return;
    const heading = slot.querySelector(".coordinate-heading");
    const target = site.target;
    const measured = overlay.coords(target);
    const running = !reducedMotion.matches && !document.hidden &&
      ["locking", "opening", "ready"].includes(root.dataset.phase);
    const lock = running && slot.querySelector(".lock-x").getAnimations()[0];
    function update() {
      // Use the crosshair timeline so the real fix lands on the ring's hold.
      const phase = running ? (lock?.effect.getComputedTiming().progress ?? 0) : 0;
      const searching = running && (phase < .51 || phase > .76);
      const label = searching ? "COORDINATE SCAN" : "TARGET COORDINATES";
      if (heading.textContent !== label) heading.textContent = label;
      let value = measured;
      if (searching) {
        const spread = .04 * (phase < .51 ? 1 - phase / .51 : (phase - .76) / .24);
        value = overlay.coords({
          latitude: target.latitude + (2 * Math.random() - 1) * spread,
          longitude: target.longitude + (2 * Math.random() - 1) * spread
        });
      }
      if (readout.textContent !== value) readout.textContent = value;
      if (running) scanTimer = setTimeout(update, 70 + Math.random() * 45);
    }
    update();
  }

  function portraitHeight() {
    if (!portrait.matches) return 0;
    const { minHeight, maxHeight, width } = design.portrait;
    const height = Math.round(window.innerHeight * width / window.innerWidth);
    return Math.max(minHeight, Math.min(maxHeight, height));
  }

  function render(intro = false) {
    lastPortraitHeight = portraitHeight();
    const previousInput = slot.querySelector(".account-name");
    const editing = previousInput && document.activeElement === previousInput;
    const stage = overlay.stage(site, design.defaults, lastPortraitHeight);
    const input = stage.querySelector(".account-name");
    if (previousInput) input.value = previousInput.value;
    slot.replaceChildren(stage);
    sequence.mount(stage, intro);
    if (editing && root.dataset.phase === "ready") {
      input.focus({ preventScroll: true });
      input.setSelectionRange(previousInput.selectionStart, previousInput.selectionEnd);
    }
  }

  byId("replay-desktop").addEventListener("click", () => render(true));
  slot.addEventListener("submit", event => {
    event.preventDefault();
    if (event.target.matches(".login")) sequence.authorize();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") sequence.skip();
  });
  reducedMotion.addEventListener("change", () => {
    syncCoordinateScan();
    if (reducedMotion.matches) sequence.skip();
  });
  function syncVisibility() {
    root.toggleAttribute("data-motion-paused", document.hidden);
    syncCoordinateScan();
  }
  document.addEventListener("visibilitychange", syncVisibility);
  function syncLayout() {
    if (["authorized", "leaving"].includes(root.dataset.phase)) return;
    if (portraitHeight() !== lastPortraitHeight) render();
  }
  portrait.addEventListener("change", syncLayout);
  window.addEventListener("resize", syncLayout);
  syncVisibility();
  render(true);
})();
