"use strict";

(() => {
  const root = document.getElementById("greeter");
  // This WebKit greeter publishes the public alias on a timer.
  const bridge = window.lightdm ?? window.__LightDMGreeter;
  const bridgeAvailable = ["authenticate", "respond", "cancel_authentication", "start_session_sync"]
    .every(method => typeof bridge?.[method] === "function");
  const xfce = bridgeAvailable && bridge.sessions?.find(session => session.key === "xfce");
  const sessionKey = xfce?.key || bridge?.default_session;
  const sessionName = xfce ? "Xfce / X11" : sessionKey || "Default session";
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const lastAccountKey = "apogee.last-signed-in-account";

  let mode = "account";
  let prompt = null;
  let submittedPassword = "";
  let previousAccount;
  const queuedPrompts = [];
  let cancellationMessage = "";
  let message = bridgeAvailable ? "" : "The LightDM sign-in service is unavailable.";
  let messageType = bridgeAvailable ? "info" : "error";

  const sequence = window.ApogeeTransitions(root, reducedMotion, phase => {
    syncPlayback();
    syncControls();
    if (phase === "ready" && bridgeAvailable && mode === "account") {
      focusCredentials();
    }
  }, launchSession);

  function conversationActive() {
    return mode === "waiting" || mode === "prompt";
  }

  function focusCredentials() {
    const field = controls.account.value.trim() ? controls.response : controls.account;
    field.focus({ preventScroll: true });
  }

  function readRememberedAccount() {
    try {
      return window.localStorage.getItem(lastAccountKey);
    } catch {
      return null;
    }
  }

  function writeRememberedAccount(username) {
    try {
      if (username) window.localStorage.setItem(lastAccountKey, username);
      else window.localStorage.removeItem(lastAccountKey);
    } catch {
      // Username prefill is optional when storage is unavailable.
    }
  }

  function syncControls() {
    const ready = bridgeAvailable && root.dataset.phase === "ready";
    const acceptingResponse = ready && mode === "prompt";
    const changingAccount = ready && conversationActive();
    controls.account.disabled = !ready;
    controls.account.readOnly = mode !== "account";
    controls.response.disabled = !ready || (mode !== "account" && !acceptingResponse);
    controls.response.placeholder = mode === "account" ? "Password" : "";
    controls.submit.disabled = !ready || (mode !== "account" && !acceptingResponse);
    keyboard?.sync(ready && mode !== "authorized", !controls.response.disabled);
    controls.changeAccount.hidden = !changingAccount;
    controls.session.hidden = changingAccount;
    controls.promptLabel.hidden = !prompt && mode !== "waiting" && mode !== "cancelling";
    const labels = { account: "Password", waiting: "Waiting for LightDM…", cancelling: "Cancelling…" };
    controls.promptLabel.textContent = prompt ? prompt.text || "Response" : labels[mode] || "Password";
    if (controls.message.textContent !== message) controls.message.textContent = message;
    controls.message.dataset.type = messageType;
  }

  function showMessage(text, type = "info") {
    message = text;
    messageType = type;
    syncControls();
  }

  function showNextPrompt() {
    if (mode !== "waiting" || !queuedPrompts.length) return;
    prompt = queuedPrompts.shift();
    const password = submittedPassword;
    submittedPassword = "";
    // Treat only the first ordinary password prompt as using the submitted password.
    if (password && prompt.type === "password" && /^password\s*:?\s*$/i.test(prompt.text)) {
      respond(password);
      return;
    }
    mode = "prompt";
    controls.response.value = "";
    controls.response.type = prompt.type;
    syncControls();
    controls.response.focus({ preventScroll: true });
  }

  function returnToAccount(text = "", type = "info") {
    mode = "account";
    prompt = null;
    submittedPassword = "";
    queuedPrompts.length = 0;
    controls.response.value = "";
    controls.response.type = "password";
    showMessage(text, type);
    if (root.dataset.phase !== "ready") sequence.ready();
    focusCredentials();
  }

  window.show_prompt = (text, type) => {
    if (!conversationActive()) return;
    // PAM can deliver a batch of prompts before receiving any responses.
    queuedPrompts.push({ text, type: type === "text" ? "text" : "password" });
    showNextPrompt();
  };

  window.show_message = (text, type) => {
    if (!conversationActive() || !text) return;
    const level = type === "error" || messageType === "error" ? "error" : "info";
    showMessage(message ? `${message}\n${text}` : text, level);
  };

  window.authentication_complete = () => {
    if (mode === "cancelling") {
      returnToAccount(cancellationMessage, cancellationMessage ? "error" : "info");
      return;
    }
    if (!conversationActive()) return;
    if (!bridge.is_authenticated) {
      returnToAccount(messageType === "error" && message ? message : "Sign-in failed. Try again.", "error");
      return;
    }
    const username = bridge.authentication_user || controls.account.value.trim();
    controls.account.value = username;
    controls.response.value = "";
    submittedPassword = "";
    // Write while the greeter still has time to save storage before session handoff.
    previousAccount = readRememberedAccount();
    writeRememberedAccount(username);
    queuedPrompts.length = 0;
    prompt = null;
    mode = "authorized";
    showMessage("");
    sequence.authorize(username, sessionName);
  };

  window.autologin_timer_expired = () => {
    // This bridge exposes the account hint and a timer, but no authenticate_autologin method.
    if (bridgeAvailable && mode === "account" && !controls.account.value) {
      controls.account.value = bridge.autologin_user || "";
    }
  };

  function beginAuthentication() {
    const username = controls.account.value.trim();
    if (!username) {
      showMessage("Enter your username.", "error");
      focusCredentials();
      return;
    }
    submittedPassword = controls.response.value;
    controls.response.value = "";
    mode = "waiting";
    showMessage("");
    try {
      bridge.cancel_autologin?.();
      const started = bridge.authenticate(username);
      if (started !== false) return;
    } catch {
      // Keep bridge errors out of the UI and logging.
    }
    returnToAccount("Could not start sign-in. Try again.", "error");
  }

  function respond(answer) {
    controls.response.value = "";
    prompt = null;
    mode = "waiting";
    syncControls();
    try {
      if (bridge.respond(answer) !== false) {
        showNextPrompt();
        return;
      }
    } catch {
      // A bridge exception can contain response details.
    }
    const error = "Could not send the response. Start sign-in again.";
    if (bridge.in_authentication) cancelAuthentication(error);
    else returnToAccount(error, "error");
  }

  function cancelAuthentication(reason = "") {
    if (!conversationActive()) return;
    const previousMode = mode;
    cancellationMessage = reason;
    submittedPassword = "";
    controls.response.value = "";
    mode = "cancelling";
    syncControls();
    try {
      if (bridge.cancel_authentication() !== false) return;
    } catch {
      // Allow a retry if the cancellation request failed.
    }
    mode = previousMode;
    showMessage("Could not cancel sign-in. Try again.", "error");
    if (mode === "prompt") controls.response.focus({ preventScroll: true });
  }

  function launchSession() {
    if (mode !== "authorized") return;
    mode = "launching";
    try {
      const started = sessionKey ? bridge.start_session_sync(sessionKey) : bridge.start_session_sync();
      if (started === true) return;
    } catch {
      // Restore the form for both a rejected and a failed session request.
    }
    if (readRememberedAccount() === controls.account.value) writeRememberedAccount(previousAccount);
    returnToAccount("Could not start the desktop session. Sign in again to retry.", "error");
  }

  const form = root.querySelector(".login");
  const find = selector => form.querySelector(selector);
  const controls = {
    account: find(".account-name"),
    response: find(".prompt-response"),
    promptLabel: find(".prompt-label"),
    submit: find(".submit"),
    changeAccount: find(".change-account"),
    session: find(".session-name"),
    message: find(".login-message")
  };
  const users = bridgeAvailable && !bridge.hide_users_hint ? bridge.users : [];
  const onlyAccount = users?.length === 1 ? users[0].name : "";
  controls.account.value = bridge?.select_user_hint || readRememberedAccount() || onlyAccount || "";
  controls.session.textContent = sessionName;
  controls.changeAccount.addEventListener("click", () => cancelAuthentication());
  const keyboard = window.ApogeeKeyboard?.(form, controls);

  const background = window.ApogeeBackground(root, sequence.frame, sequence.backgroundFailed);

  function syncPlayback() {
    const visible = !document.hidden && root.dataset.phase !== "launching";
    background.setMode(reducedMotion.matches ? "still" : visible ? "play" : "pause");
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    if (!bridgeAvailable || root.dataset.phase !== "ready") return;
    if (mode === "account") beginAuthentication();
    else if (mode === "prompt") respond(controls.response.value);
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || event.repeat) return;
    if (keyboard?.dismiss()) return;
    if (conversationActive()) cancelAuthentication();
    else if (sequence.skip()) background.skipIntro();
  });
  reducedMotion.addEventListener("change", () => {
    sequence.resetClock();
    if (reducedMotion.matches) sequence.skip();
    syncPlayback();
  });

  function syncVisibility() {
    root.toggleAttribute("data-motion-paused", document.hidden);
    syncPlayback();
  }

  document.addEventListener("visibilitychange", syncVisibility);
  if (reducedMotion.matches) sequence.skip();
  syncVisibility();
  syncControls();
})();
