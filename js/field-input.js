import { ageUnit, canEdit, formatDuration, inputs, readNumber, validInput } from "./input-rules.js";
import { t } from "./i18n.js";

// beforeinput covers normal edits. Keep the last accepted text for input methods
// that cannot cancel beforeinput (including some mobile keyboards).
export function guardInputs(root, profileFor, rejectPaste) {
  const previous = new WeakMap();
  const guarded = el => el.matches("input[data-restricted]:not([readonly])");
  function remember(el) {
    previous.set(el, { value: el.value, start: el.selectionStart, end: el.selectionEnd });
  }
  function proposed(el, data) {
    return el.value.slice(0, el.selectionStart) + data + el.value.slice(el.selectionEnd);
  }
  root.addEventListener("focusin", ({ target }) => {
    if (guarded(target)) remember(target);
  });
  root.addEventListener("paste", event => {
    const el = event.target;
    if (!guarded(el) || !event.clipboardData) return;
    const text = event.clipboardData.getData("text/plain");
    if (!validInput(profileFor(el), proposed(el, text))) {
      event.preventDefault();
      rejectPaste();
    }
  });
  root.addEventListener("beforeinput", event => {
    const el = event.target;
    if (!guarded(el) || event.isComposing) return;
    remember(el);
    if (!event.cancelable || event.data == null || !event.inputType.startsWith("insert")) return;
    const value = proposed(el, event.data);
    const paste = event.inputType === "insertFromPaste";
    if (!(paste ? validInput : canEdit)(profileFor(el), value)) {
      event.preventDefault();
      if (paste) rejectPaste();
    }
  });
  return function accept(event) {
    const el = event.target;
    if (!guarded(el)) return true;
    if (event.isComposing) return false;
    const old = previous.get(el) ?? { value: el.defaultValue, start: 0, end: 0 };
    if (old.value === el.value) return false;
    const paste = event.inputType === "insertFromPaste" || event.inputType === "insertFromDrop";
    const deleting = event.inputType?.startsWith("delete") && el.value.length < old.value.length;
    if (!deleting && !(paste ? validInput : canEdit)(profileFor(el), el.value)) {
      el.value = old.value;
      el.setSelectionRange(old.start, old.end);
      if (paste) rejectPaste();
      return false;
    }
    remember(el);
    return true;
  };
}

function updateNote(input, note, locale) {
  const { bind } = input.dataset;
  const value = input.value;
  let text = "";
  if (bind === "skipChance") {
    const chance = value === "" ? 0 : readNumber(inputs.skipChance, value);
    if (chance !== null) text = t(locale, "participation", {
      p: (100 - chance).toLocaleString(locale, { maximumFractionDigits: 8 })
    });
  } else {
    const time = formatDuration(value, locale);
    if (time) text = bind === "hiddenTime" ? t(locale, "revealAfter", { time }) : time;
  }
  note.textContent = text;
  note.hidden = !text;
}

export function updateFieldFeedback(root, locale, errors, showError) {
  const byTarget = new Map(errors.map(issue => [issue.target, issue]));
  for (const input of root.querySelectorAll(".field [data-bind][id], .field [data-action=dictionary]")) {
    const field = input.closest(".field");
    const unit = field.querySelector("[data-unit=age]");
    if (unit) unit.textContent = ageUnit(input.value, locale);
    const issue = byTarget.get(input.id);
    const note = field.querySelector("[data-note]");
    if (note) {
      if (issue) note.hidden = true;
      else updateNote(input, note, locale);
    }

    const invalid = !!issue && showError(input, issue);
    const id = input.id + "-error";
    let message = document.getElementById(id);
    if (invalid) {
      if (!message) {
        message = document.createElement("small");
        message.className = "field-error";
        message.id = id;
        field.append(message);
      }
      message.textContent = issue.message;
    } else message?.remove();
    input.setAttribute("aria-invalid", String(invalid));
    const descriptions = (input.getAttribute("aria-describedby") || "").split(" ")
      .filter(key => key && key !== id && key !== note?.id);
    if (invalid) descriptions.push(id);
    if (note && !note.hidden) descriptions.push(note.id);
    if (descriptions.length) input.setAttribute("aria-describedby", descriptions.join(" "));
    else input.removeAttribute("aria-describedby");
  }
}
