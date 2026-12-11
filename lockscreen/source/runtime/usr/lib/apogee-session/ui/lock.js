"use strict";
// The view draws the scene. The Xfce dialog owns the editable field and every action.
(() => {
  const root = document.querySelector("#greeter");
  const q = selector => root.querySelector(selector);
  const stage = q(".stage");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const send = message => window.webkit.messageHandlers.art.postMessage(message);
  const sequence = ApogeeTransitions(root, reduced, phase => {
    if (phase === "ready") requestAnimationFrame(layout);
  }, () => {});
  const background = ApogeeBackground(root, sequence.frame, () => {
    sequence.backgroundFailed();
    send("failure");
  });
  function layout() {
    if (root.dataset.phase !== "ready") return;
    const viewport = root.getBoundingClientRect();
    if (!viewport.width || !viewport.height) return;
    // Fractions of the painted viewport, expressed as integers for the native
    // dialog. Both ends of each rectangle use the same rounding convention.
    const rects = [".prompt-response", ".keyboard-toggle", ".submit"].flatMap(selector => {
      const r = q(selector).getBoundingClientRect();
      return [(r.left - viewport.left) / viewport.width, (r.top - viewport.top) / viewport.height,
              (r.right - viewport.left) / viewport.width, (r.bottom - viewport.top) / viewport.height];
    });
    const scale = stage.getBoundingClientRect().height / stage.offsetHeight;
    const fontSize = parseFloat(getComputedStyle(q(".prompt-response")).fontSize);
    const values = [...rects, fontSize * scale / viewport.height];
    send("bounds " + values.map(n => Math.round(n * 1000000)).join(" "));
  }
  function fitScene() {
    const viewport = root.getBoundingClientRect();
    if (!viewport.width || !viewport.height) return;
    const scale = Math.min(viewport.width / stage.offsetWidth, viewport.height / stage.offsetHeight);
    stage.style.setProperty("--scene-scale", String(scale));
    layout();
  }
  q(".keyboard-toggle").hidden = false;
  q(".keyboard-toggle").disabled = false;
  q(".submit").disabled = false;
  q(".session-name").textContent = "Xfce / X11";
  q(".prompt-response").placeholder = "";
  q(".login-field").style.outline = "1px solid #e7cb90";
  q(".login-field").style.outlineOffset = "1px";
  const log=q(".session-log");
  new MutationObserver(() => {
    if (log.textContent.includes("LIGHTDM   handing off display"))
      log.textContent=log.textContent.replace("LIGHTDM   handing off display","XFCE     resuming desktop");
  }).observe(log,{childList:true});
  window.apogeeLock = {
    hint(empty) { q(".prompt-response").placeholder = empty ? "Password" : ""; },
    keyboard(open) { q(".keyboard-toggle").setAttribute("aria-expanded",String(open)); },
    account(value) { q(".account-name").value = value; },
    message(value) { q(".login-message").textContent=value; },
    prompt(value) { q(".prompt-label").textContent=value; q(".prompt-label").hidden=!value; layout(); },
    authorized() {
      if (root.dataset.phase !== "ready") sequence.ready();
      sequence.authorize(q(".account-name").value,"Xfce / X11");
    }
  };
  fitScene();
  const viewportObserver = new ResizeObserver(fitScene);
  viewportObserver.observe(root);
  const fieldObserver = new ResizeObserver(layout);
  fieldObserver.observe(q(".prompt-response"));
  document.fonts.ready.then(layout);
  addEventListener("resize",fitScene);
  if (reduced.matches) sequence.ready();
  background.setMode(reduced.matches ? "still" : "play");
  send("loaded");
})();

