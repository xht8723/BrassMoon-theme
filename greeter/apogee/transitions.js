"use strict";

window.ApogeeTransitions = function (root, reducedMotion, onPhase, launchSession) {
  const form = root.querySelector(".login");
  const reticle = root.querySelector(".reticle");
  const phase = () => root.dataset.phase;
  const inIntro = () => ["mapping", "locking", "opening"].includes(phase());
  let timer;
  let lockAnimations;

  // Match the 30 and 60 fps background exports.
  const lockingAt = 2.0005097111617216;
  const openingAt = lockingAt + .18;
  const readyAt = openingAt + .26;

  function change(next) {
    clearTimeout(timer);
    root.dataset.phase = next;
    form.inert = inIntro();
    onPhase(next);
  }

  function ready() {
    form.querySelector(".authorized-view").hidden = true;
    change("ready");
  }

  function frame(seconds) {
    if (reducedMotion.matches) {
      lockAnimations = null;
      return;
    }
    if (inIntro()) {
      if (seconds >= readyAt) ready();
      else if (seconds >= openingAt && phase() !== "opening") change("opening");
      else if (seconds >= lockingAt && phase() === "mapping") change("locking");
    }
    if (phase() === "mapping") return;
    lockAnimations ??= reticle.getAnimations({ subtree: true });
    const elapsed = seconds < openingAt ? 5 * (seconds - lockingAt) : .9 + seconds - openingAt;
    // The footer's baked coordinates and the live reticle share this clock.
    const lockTime = (Math.max(elapsed, 0) * 1000) % 6400;
    for (const animation of lockAnimations) animation.currentTime = lockTime;
  }

  function backgroundFailed() {
    if (inIntro()) ready();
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
    const panel = form.querySelector(".authorized-view");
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
    if (inIntro()) {
      ready();
      return true;
    }
    finish();
    return false;
  }

  return { authorize, backgroundFailed, frame, ready, skip, resetClock() { lockAnimations = null; } };
};
