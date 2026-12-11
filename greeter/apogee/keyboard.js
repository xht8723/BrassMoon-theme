"use strict";

window.ApogeeKeyboard = function (form, controls) {
  const panel = document.getElementById("touch-keyboard");
  const toggle = form.querySelector(".keyboard-toggle");
  const fields = [controls.account, controls.response];
  const rows = [
    [..."\x601234567890-=", "Backspace"],
    ["Tab", ..."qwertyuiop[]\\"],
    ["Caps", ..."asdfghjkl;'", "Enter"],
    ["Shift", ..."zxcvbnm,./", "Shift"],
    ["Hide", "Space", "Left", "Right"]
  ];
  const plain = "\x601234567890-=[]\\;',./";
  const shifted = "~!@#$%^&*()_+{}|:\"<>?";
  const labels = { Left: "←", Right: "→" };
  const descriptions = {
    Left: "Move caret left", Right: "Move caret right", Caps: "Caps Lock",
    Tab: "Switch login field", Hide: "Hide keyboard"
  };
  const weights = { Backspace: 1.8, Tab: 1.3, Caps: 1.6, Enter: 2, Shift: 2.2, Space: 8 };
  let target;
  let shift = false;
  let caps = false;

  function editable(field) {
    return field && !field.disabled && !field.readOnly;
  }

  function currentField() {
    if (editable(target)) return target;
    if (controls.account.value.trim() && editable(controls.response)) return controls.response;
    return fields.find(editable);
  }

  function character(key) {
    if (key === "Space") return " ";
    if (/^[a-z]$/.test(key)) return shift !== caps ? key.toUpperCase() : key;
    const symbol = plain.indexOf(key);
    return shift && symbol !== -1 ? shifted[symbol] : key;
  }

  function updateLabels() {
    for (const button of panel.querySelectorAll("button")) {
      const key = button.dataset.key;
      button.textContent = key.length === 1 ? character(key) : labels[key] || key;
      if (key === "Caps" || key === "Shift") {
        button.setAttribute("aria-pressed", String(key === "Caps" ? caps : shift));
      }
    }
  }

  function build() {
    for (const row of rows) {
      const line = document.createElement("div");
      line.className = "key-line";
      for (const key of row) {
        const button = document.createElement("button");
        button.type = "button";
        // Physical Tab navigates the login form. The on-screen keys retain the field's caret.
        button.tabIndex = -1;
        button.dataset.key = key;
        if (key.length > 1) button.className = "function-key";
        if (descriptions[key]) button.setAttribute("aria-label", descriptions[key]);
        if (weights[key]) button.style.setProperty("--weight", weights[key]);
        line.append(button);
      }
      panel.append(line);
    }
  }

  function setOpen(open) {
    if (open && !panel.childElementCount) build();
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    toggle.title = open ? "Hide keyboard" : "Show keyboard";
    toggle.setAttribute("aria-label", toggle.title);
    shift = caps = false;
    if (open) updateLabels();
  }

  function dismiss() {
    if (panel.hidden) return false;
    setOpen(false);
    const field = currentField();
    if (field) field.focus({ preventScroll: true });
    else toggle.disabled = true;
    return true;
  }

  function sync(available, typing) {
    toggle.disabled = !available || (!typing && panel.hidden);
    if (!available && !panel.hidden) setOpen(false);
    if (!panel.hidden) {
      for (const button of panel.querySelectorAll("button")) {
        button.disabled = !typing && button.dataset.key !== "Hide";
      }
    }
  }

  function moveOrDelete(field, key) {
    let start = field.selectionStart;
    let end = field.selectionEnd;
    if (start === end) {
      // Move by a visible character, including combined accents and surrogate pairs.
      const segments = new Intl.Segmenter().segment(field.value);
      if (key === "Right") {
        const next = segments.containing(end);
        if (next) end = next.index + next.segment.length;
      } else if (start > 0) {
        start = segments.containing(start - 1).index;
      }
    }
    if (key === "Backspace") {
      if (start === end) return;
      field.setRangeText("", start, end, "end");
      field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "deleteContentBackward" }));
    } else {
      const caret = key === "Left" ? start : end;
      field.setSelectionRange(caret, caret);
    }
  }

  fields.forEach(field => field.addEventListener("focus", () => { target = field; }));
  // Keep the input focused. WebKitGTK can deliver a touch release without a click.
  for (const element of [toggle, panel]) {
    let touched;
    element.addEventListener("mousedown", event => { event.preventDefault(); });
    element.addEventListener("touchstart", event => {
      touched = event.touches.length === 1 ? event.target.closest("button") : null;
      event.preventDefault();
    }, { passive: false });
    element.addEventListener("touchcancel", () => { touched = null; });
    element.addEventListener("touchend", event => {
      event.preventDefault();
      const touch = event.changedTouches[0];
      const released = document.elementFromPoint(touch.clientX, touch.clientY)?.closest("button");
      if (!event.touches.length && touched && touched === released) touched.click();
      touched = null;
    }, { passive: false });
  }
  toggle.addEventListener("click", () => {
    if (!dismiss()) {
      const field = currentField();
      if (!field) return;
      setOpen(true);
      sync(true, true);
      field.focus({ preventScroll: true });
    }
  });

  panel.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button || button.disabled || panel.hidden) return;
    const key = button.dataset.key;
    if (key === "Hide") { dismiss(); return; }
    const field = currentField();
    if (!field) return;
    field.focus({ preventScroll: true });
    if (key === "Shift" || key === "Caps") {
      if (key === "Shift") shift = !shift;
      else caps = !caps;
      updateLabels();
    } else if (key === "Tab") {
      fields.find(other => other !== field && editable(other))?.focus({ preventScroll: true });
    } else if (key === "Enter") {
      if (!controls.submit.disabled) form.requestSubmit(controls.submit);
    } else if (key === "Backspace" || key === "Left" || key === "Right") {
      moveOrDelete(field, key);
    } else {
      const text = character(key);
      field.setRangeText(text, field.selectionStart, field.selectionEnd, "end");
      field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
      if (shift) {
        shift = false;
        updateLabels();
      }
    }
  });
  toggle.hidden = false;
  return { sync, dismiss };
};
