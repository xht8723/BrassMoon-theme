"use strict";

window.ApogeeBackground = function (root, onFrame, onFailure) {
  const video = root.querySelector(".background");
  const backing = root.querySelector(".loop-backing");
  const hold = root.querySelector(".loop-frame");
  const loopStart = 3;
  const loopEnd = 28.6;
  const rewindAt = loopEnd - .12;
  const stillFrame = 4.8;
  const hasFrameCallback = typeof video.requestVideoFrameCallback === "function";
  let mode;
  let request;
  let attempt;
  let startupTimer;
  let frameAt = 0;
  let savedLoopFrame = false;
  let rewind;
  let skipWhenLoaded = false;
  let failed = false;

  function fail() {
    if (failed) return;
    failed = true;
    attempt = rewind = null;
    clearTimeout(startupTimer);
    stopWatching();
    video.pause();
    video.hidden = hold.hidden = true;
    onFailure();
  }

  function paintThen(action) {
    requestAnimationFrame(() => requestAnimationFrame(action));
  }

  function saveLoopFrame() {
    if (savedLoopFrame || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
    hold.width = video.videoWidth;
    hold.height = video.videoHeight;
    try {
      const context = hold.getContext("2d", { alpha: false });
      context.drawImage(video, 0, 0);
      // This patch of the fixed-resolution loop frame always contains lit contours.
      const { data } = context.getImageData(512, 384, 64, 64);
      savedLoopFrame = data.some((value, index) => index % 4 === 0 && value > 24);
      if (savedLoopFrame) {
        // Keep the same frame behind the player. WebKit can briefly leave its
        // composited video layer empty even after reporting a presented frame.
        backing.width = hold.width;
        backing.height = hold.height;
        backing.getContext("2d", { alpha: false }).drawImage(hold, 0, 0);
        backing.hidden = false;
      }
    } catch {
      // Playback can continue if this WebKit renderer cannot copy a frame.
    }
  }

  function wrapLoop() {
    if (rewind || failed || mode !== "play") return;
    saveLoopFrame();
    hold.hidden = !savedLoopFrame;
    const handoff = { seekStarted: false, presentedAt: null, revealing: false };
    rewind = handoff;
    onFrame(loopStart);
    // Stop the outgoing player while WebKit paints the cover. Otherwise a
    // delayed paint can let playback hit EOF and clear the video surface.
    attempt = null;
    video.pause();

    // Paint the held frame first and seek before the decoder reaches EOF.
    paintThen(() => {
      if (rewind !== handoff) return;
      handoff.seekStarted = true;
      video.currentTime = loopStart;
      if (mode === "play" && video.paused) play();
    });
  }

  function revealVideo(handoff) {
    handoff.revealing = true;
    paintThen(() => {
      if (rewind !== handoff) return;
      function finish() {
        if (rewind !== handoff) return;
        rewind = null;
        hold.hidden = true;
        onFrame(handoff.presentedAt);
      }
      if (hold.hidden) finish();
      else {
        const fade = hold.animate({ opacity: [1, 0] }, { duration: 100, fill: "forwards" });
        fade.onfinish = () => {
          finish();
          fade.cancel();
        };
      }
    });
  }

  function sample(seconds) {
    if (failed || video.seeking || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
    frameAt = seconds;
    if (seconds >= loopStart) clearTimeout(startupTimer);

    if (rewind) {
      // A seeked event can fire before WebKit presents the new video frame.
      if (!rewind.seekStarted || seconds < loopStart || seconds >= loopEnd - 1) return;
      const presentedAgain = rewind.presentedAt !== null;
      rewind.presentedAt = seconds;
      if (presentedAgain && !rewind.revealing) revealVideo(rewind);
      return;
    }

    if (seconds >= rewindAt) {
      wrapLoop();
      return;
    }
    if (seconds >= loopStart && seconds < loopStart + .12) saveLoopFrame();
    if (!hold.hidden) hold.hidden = true;
    onFrame(seconds);
  }

  function watch() {
    if (!hasFrameCallback || request != null || mode !== "play" || failed) return;
    request = video.requestVideoFrameCallback((_, metadata) => {
      request = null;
      sample(metadata.mediaTime);
      watch();
    });
  }

  function stopWatching() {
    if (request == null) return;
    video.cancelVideoFrameCallback(request);
    request = null;
  }

  function play() {
    const playing = video.play();
    attempt = playing;
    playing.then(watch, () => {
      if (attempt === playing) fail();
    });
    watch();
  }

  function skipIntro() {
    if (failed || mode === "still") return;
    if (video.readyState >= HTMLMediaElement.HAVE_METADATA) video.currentTime = loopStart;
    else skipWhenLoaded = true;
  }

  video.addEventListener("loadedmetadata", () => {
    if (mode === "still") video.currentTime = stillFrame;
    else if (skipWhenLoaded) video.currentTime = loopStart;
    skipWhenLoaded = false;
  });
  video.addEventListener("seeked", () => {
    if (mode === "still") paintThen(() => {
      if (mode === "still" && !video.seeking) hold.hidden = true;
    });
  });
  video.addEventListener("ended", wrapLoop);
  video.addEventListener("timeupdate", () => {
    if (mode !== "play") return;
    if (video.currentTime >= rewindAt) wrapLoop();
    else if (!hasFrameCallback && (!rewind || video.currentTime > loopStart + .04)) {
      sample(video.currentTime);
    }
  });
  video.addEventListener("error", fail, { once: true });
  video.muted = true;
  video.src = video.dataset.source;

  return {
    skipIntro,
    setMode(next) {
      if (mode === next || failed) return;
      mode = next;
      attempt = null;
      clearTimeout(startupTimer);
      if (mode === "play") {
        if (frameAt < loopStart) startupTimer = setTimeout(fail, 8000);
        if (video.ended) wrapLoop();
        else play();
      } else {
        stopWatching();
        video.pause();
        if (mode === "still") {
          rewind = null;
          if (video.readyState >= HTMLMediaElement.HAVE_METADATA) video.currentTime = stillFrame;
        }
      }
    }
  };
};
