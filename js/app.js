import { APP_TITLE, DEFAULT_OOC } from "./constants.js";
import {
  createEmptyDraft, addSlot, addIntention, createCondition, detachKey,
  allVariants, applyTranslations, scenarioId, syncFtlKeys, unlockTitle, newScenarioId, referencesTo, renameSlot, setText
} from "./draft.js";
import { percentages, removeVariant, setPercentage, validRatio } from "./probabilities.js";
import { getField } from "./catalogs.js";
import { chanceInput, conditionInput, inputs, skipValue } from "./input-rules.js";
import { guardInputs, updateFieldFeedback } from "./field-input.js";
import { loadDraft, loadLocale, loadTheme, saveDraft, saveLocale, saveTheme } from "./storage.js";
import { t } from "./i18n.js";
import { controlId, validateDraft, validSlotId } from "./validation.js";
import { buildExportArtifacts } from "./exporters.js";
import { editorView, checksView, exportView, tabLabel, percent, errorHint } from "./view.js";
import { COOLDOWN, translateTitles } from "./translator.js";
import { translationDialog, confirmChange, openImport, openSettings, pickToken, pickValue } from "./dialogs.js";

export function mountApp(root) {
  const saved = loadDraft();
  const state = {
    draft: saved ?? createEmptyDraft(), locale: loadLocale(), theme: loadTheme(),
    sort: "priority", collapsed: new Set(), roundOpen: true
  };
  const undo = [], redo = [];
  const reviewed = new Set();
  let editing = null;
  let nextTranslation = 0;
  let previousEdit, timer, artifacts;
  const tr = (key, p) => t(state.locale, key, p);
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.setAttribute("role", "status");
  document.body.append(toast);
  // Keep the tooltip outside the horizontally scrolling tab strip.
  const tooltip = document.createElement("div");
  const tipTargets = ":is(.error-count, [data-tab-hint])";
  tooltip.className = "editor-tooltip";
  tooltip.setAttribute("role", "tooltip");
  tooltip.hidden = true;
  document.body.append(tooltip);
  const byId = id => document.getElementById(id);
  const query = selector => root.querySelector(selector);
  const action = key => query(`[data-action="${key}"]`);

  function notify(message) {
    clearTimeout(timer);
    toast.textContent = message;
    toast.classList.add("shown");
    timer = setTimeout(() => toast.classList.remove("shown"), 3500);
  }

  function updateBadge(container, errors, scope) {
    const badge = container.querySelector(".error-count");
    badge.hidden = !errors.length;
    badge.textContent = errors.length || "";
    badge.setAttribute("aria-label", errorHint(state.locale, errors, scope));
  }

  function showTooltip(target) {
    tooltip.classList.toggle("error-tooltip", target.matches(".error-count"));
    tooltip.textContent = target.dataset.tabHint ?? target.getAttribute("aria-label");
    tooltip.hidden = false;
    const rect = target.getBoundingClientRect();
    const gap = 8;
    const left = rect.left + (rect.width - tooltip.offsetWidth) / 2;
    const below = rect.bottom + gap;
    const above = rect.top - tooltip.offsetHeight - gap;
    tooltip.style.left = Math.max(gap, Math.min(left, document.documentElement.clientWidth - tooltip.offsetWidth - gap)) + "px";
    tooltip.style.top = (below + tooltip.offsetHeight + gap <= window.innerHeight ? below : Math.max(gap, above)) + "px";
  }

  function hideTooltip() {
    tooltip.hidden = true;
  }

  function remember(key) {
    const now = Date.now();
    if (!key || previousEdit?.key !== key || now - previousEdit.time > 1000) {
      undo.push(structuredClone(state.draft));
      if (undo.length > 100) undo.shift();
    }
    previousEdit = { key, time: now };
    redo.length = 0;
  }

  function travel(from, to) {
    if (!from.length) return;
    to.push(state.draft);
    state.draft = from.pop();
    previousEdit = null;
    render();
  }

  function change(callback, message, focus) {
    remember();
    callback();
    render();
    if (focus) byId(focus)?.focus();
    if (message) notify(message);
  }

  function context(element) {
    const slot = state.draft.slots.find(s => s.uid === element.closest("[data-slot]")?.dataset.slot);
    const item = slot?.intentions.find(i => i.uid === slot.active);
    const scope = element.closest("[data-scope]")?.dataset.scope;
    const rules = scope && (slot ?? state.draft)[scope];
    const rule = rules?.find(r => r.uid === element.closest("[data-rule]")?.dataset.rule);
    const tab = element.closest("[data-tab]")?.dataset.tab;
    return { slot, item, scope, rules, rule, tab, index: Number(element.dataset.index) };
  }

  function reviewDraft() {
    syncFtlKeys(state.draft);
    state.validation = validateDraft(state.draft, state.locale);
    return state.validation;
  }

  function feedback() {
    updateFieldFeedback(root, state.locale, state.validation.errors, (input, issue) =>
      input !== editing && (reviewed.has(input.id) || issue.code === "badChance" || !!input.value));
  }

  function refresh(result = reviewDraft()) {
    const { draft, locale } = state;
    artifacts = buildExportArtifacts(draft);
    query(".validation-section").innerHTML = checksView(result, locale);
    query(".export-section").innerHTML = exportView(artifacts, result, locale);
    updateTranslateButton();
    const previews = new Map(allVariants(draft).map(item => [item.uid, item.keys.name]));
    previews.set("scenario", scenarioId(draft));
    for (const code of root.querySelectorAll("[data-preview-id]"))
      code.textContent = previews.get(code.dataset.previewId);
    action("undo").disabled = !undo.length;
    action("redo").disabled = !redo.length;
    for (const slot of draft.slots) {
      const area = query(`[data-slot="${slot.uid}"]`);
      const errors = result.errors.filter(i => i.slot === slot.uid);
      updateBadge(area.querySelector(".slot-header"), errors, "slot");
      area.querySelector(".slot-header code").textContent = slot.id;
      const shares = percentages(slot.intentions);
      slot.intentions.forEach((item, index) => {
        const tab = byId("tab-" + item.uid);
        tab.title = tabLabel(locale, item, index);
        tab.querySelector(".tab-name").textContent = tab.title;
        tab.querySelector("b").textContent = percent(locale, shares[index]) + "%";
        updateBadge(tab, errors.filter(i => i.item === item.uid), "tab");
      });
    }
    feedback();
    if (!tooltip.hidden) {
      const hovered = query(tipTargets + ":not([hidden]):hover");
      if (hovered) showTooltip(hovered);
      else hideTooltip();
    }
    if (saveDraft(draft) === false) notify(tr("failedSave"));
  }

  function render(showExisting = false) {
    const heights = new Map(Array.from(root.querySelectorAll("textarea[data-text]"), el => [el.id, el.style.height]));
    document.documentElement.lang = state.locale;
    document.documentElement.dataset.theme = state.theme;
    document.title = APP_TITLE + (state.draft.title ? " · " + state.draft.title : "");
    reviewDraft();
    editing = null;
    if (showExisting) for (const issue of state.validation.errors) reviewed.add(issue.target);
    root.innerHTML = editorView(state);
    query(".round").ontoggle = event => {
      if (event.target.isConnected) state.roundOpen = event.target.open;
    };
    for (const [id, height] of heights) if (byId(id)) byId(id).style.height = height;
    refresh(state.validation);
    for (const current of root.querySelectorAll(".tab.current")) {
      const row = current.parentElement;
      if (current.offsetLeft + current.offsetWidth > row.clientWidth)
        row.scrollLeft = current.offsetLeft + current.offsetWidth - row.clientWidth;
    }
  }

  function jump(issue) {
    reviewed.add(issue.target);
    const slot = state.draft.slots.find(s => s.uid === issue.slot);
    if (slot) {
      state.collapsed.delete(slot.uid);
      if (issue.item) slot.active = issue.item;
    } else state.roundOpen = true;
    render();
    const target = byId(issue.target);
    if (!target) return;
    target.scrollIntoView({ block: "center", inline: "nearest" });
    target.focus({ preventScroll: true });
    target.classList.add("highlight");
    setTimeout(() => target.classList.remove("highlight"), 2000);
  }

  async function sendArtifact(kind, copy) {
    if (!(kind === "scenario" ? state.validation.canYaml : state.validation.canFtl)) return;
    const { content, filename } = artifacts[kind];
    if (content === null) return;
    if (copy) {
      try {
        await navigator.clipboard.writeText(content);
      } catch {
        byId("preview-" + kind).select();
        notify(tr("copyFail"));
        return;
      }
    } else {
      const url = URL.createObjectURL(new Blob([content], { type: "text/plain;charset=utf-8" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    notify(tr(copy ? "copied" : "downloaded"));
  }

  function confirmDelete(name, callback, message) {
    confirmChange(state.locale, tr("remove", { name }), "delete", () => change(callback, message));
  }

  function editText(item, field, value, caret) {
    const id = controlId(item, field);
    change(() => setText(state.draft, item, field, value), "", id);
    if (caret !== undefined) byId(id)?.setSelectionRange(caret, caret);
  }

  function switchTab(slot, uid) {
    slot.active = uid;
    previousEdit = null;
    render();
    byId("tab-" + uid).focus({ preventScroll: true });
  }

  function updateTranslateButton() {
    const button = action("translate");
    if (button) button.disabled = Date.now() < nextTranslation;
  }

  async function translate() {
    if (state.locale !== "ru" || Date.now() < nextTranslation) return;
    nextTranslation = Date.now() + COOLDOWN;
    updateTranslateButton();
    setTimeout(updateTranslateButton, COOLDOWN);
    const controller = new AbortController();
    const dialog = translationDialog(state.locale, controller);
    const draft = state.draft;
    let translations;
    try {
      translations = await translateTitles(draft, controller.signal, dialog.progress);
    } catch (error) {
      if (dialog.open) dialog.fail(error.message === "quota");
      return;
    }
    if (!dialog.open || draft !== state.draft) return;
    dialog.close();
    change(() => applyTranslations(draft, translations), tr("translated"));
  }

  function handleClick(event) {
    const el = event.target.closest("[data-action]");
    if (!el || el.disabled) return;
    const { action: command, value, field, kind } = el.dataset;
    const { slot, item, scope, rules, rule, tab, index } = context(el);
    const draft = state.draft;
    const recalc = () => tr("recalculated", { slot: slot.id });
    switch (command) {
      case "undo": return travel(undo, redo);
      case "redo": return travel(redo, undo);
      case "edit-title":
        return confirmChange(state.locale, tr(item ? "editNameConfirm" : "editScenarioConfirm"), "editTitle",
          () => change(() => unlockTitle(draft, item), "", item ? controlId(item, "name") : "scenario-title"));
      case "translate":
        if (state.locale !== "ru" || Date.now() < nextTranslation) return;
        if (!draft.title.trim() || allVariants(draft).some(i => !i.text.name?.trim())) return notify(tr("translateMissing"));
        return confirmChange(state.locale, tr("translateConfirm"), "translate", translate);
      case "settings": {
        const box = openSettings(state, (key, selected) => {
          state[key] = selected;
          const save = { locale: saveLocale, theme: saveTheme };
          save[key](selected);
          render();
        });
        box.addEventListener("close", () => action("settings").focus({ preventScroll: true }), { once: true });
        return;
      }
      case "reset":
        return confirmChange(state.locale, tr("resetConfirm"), "reset", () => change(() => {
          reviewed.clear();
          state.draft = createEmptyDraft();
          state.roundOpen = true;
          state.collapsed.clear();
        }));
      case "import":
        return openImport(state, (candidate, message) => change(() => {
          state.draft = candidate;
          reviewed.clear();
          for (const issue of validateDraft(candidate, state.locale).errors) reviewed.add(issue.target);
          state.roundOpen = true;
          state.collapsed.clear();
        }, message));
      case "copy":
      case "download": return sendArtifact(kind, command === "copy");
      case "jump": return jump(state.validation.issues[index]);
      case "categories": {
        const menu = query(".category-menu");
        menu.hidden = !menu.hidden;
        el.setAttribute("aria-expanded", String(!menu.hidden));
        return;
      }
      case "category": return change(() => draft.category = value);
      case "regenerate": return change(() => newScenarioId(draft));
      case "collapse":
        if (state.collapsed.has(slot.uid)) state.collapsed.delete(slot.uid);
        else state.collapsed.add(slot.uid);
        return render();
      case "add-slot": {
        let added;
        change(() => added = addSlot(draft));
        byId(controlId(added, "id")).focus();
        return;
      }
      case "remove-slot":
        if (slot === draft.slots[0]) return;
        return confirmChange(state.locale, tr("removeMember",{id:slot.id}), "delete",
          () => change(() => draft.slots.splice(draft.slots.indexOf(slot), 1)), referencesTo(draft, slot));
      case "tab": return switchTab(slot, tab);
      case "add-variant":
        change(() => addIntention(draft, slot, item), recalc());
        byId(slot.active + "-name").focus();
        return;
      case "remove-variant": {
        const variants = slot.intentions;
        const i = variants.findIndex(v => v.uid === tab);
        if (variants.length === 1) return;
        return confirmDelete(tabLabel(state.locale, variants[i], i), () => {
          removeVariant(variants, i);
          if (slot.active === tab) slot.active = variants[Math.min(i, variants.length - 1)].uid;
        }, recalc());
      }
      case "add-rule": {
        const next = createCondition(scope);
        if (scope === "preEntries") next.source = "";
        return change(() => rules.push(next), "", controlId(next,"field"));
      }
      case "remove-rule":
        return confirmDelete(tr(scope), () => rules.splice(rules.indexOf(rule), 1));
      case "remove-value":
        return confirmDelete(rule.key[index], () => rule.key.splice(index, 1));
      case "add-job":
        return change(() => rule.key.push({job:"",count:""}));
      case "remove-job":
        return confirmDelete(rule.key[index].job || tr("job"), () => rule.key.splice(index,1));
      case "dictionary":
        return pickValue(state, el.dataset.dict, id => change(() => {
          if (rule.field === "Crew") rule.key[index].job = id;
          else if (Array.isArray(rule.key)) {
            if (!rule.key.includes(id)) rule.key.push(id);
          } else rule.key = id;
        }, "", el.id));
      case "token": {
        const control = byId(controlId(item, field));
        const start = control.selectionStart, end = control.selectionEnd;
        const text = control.value;
        return pickToken(state, token => editText(item, field, text.slice(0,start) + token + text.slice(end), start + token.length));
      }
      case "default": {
        const insert = () => editText(item, "infoOOC", DEFAULT_OOC[state.locale]);
        if (item.text.infoOOC) confirmChange(state.locale, tr("replaceOoc"), "replace", insert);
        else insert();
        return;
      }
      case "detach":
        return change(() => detachKey(draft, item, field));
    }
  }

  const acceptInput = guardInputs(root, el => {
    const { bind } = el.dataset;
    if (bind === "chance") return chanceInput(context(el).slot.intentions.length);
    if (inputs[bind]) return inputs[bind];
    const { scope, rule } = context(el);
    return conditionInput(getField(scope, rule.field));
  }, () => notify(tr("pasteRejected")));

  function handleInput(event) {
    const el = event.target;
    const { bind, text } = el.dataset;
    if (!bind || el.readOnly || el.tagName === "SELECT" || el.type === "checkbox" || !acceptInput(event)) return;
    editing = el;
    const { slot, item, rule, index } = context(el);
    const draft = state.draft;
    remember(el.id);
    switch (bind) {
      case "text":
        setText(draft, item, text, el.value);
        syncTexts();
        break;
      case "title": draft.title = el.value; break;
      case "slotId": {
        const name = el.value;
        // Preserve the last usable ID and its references during incomplete edits.
        if (!validSlotId(name) || draft.slots.some(s => s !== slot && s.id === name)) {
          slot.pendingId = name;
          break;
        }
        delete slot.pendingId;
        const old = slot.id;
        renameSlot(draft, slot, name);
        for (const opt of root.querySelectorAll('select[data-bind="source"] option')) {
          if (!old || opt.value !== old) continue;
          opt.value = name;
          opt.textContent = name + (opt.disabled ? " ⟲" : "");
        }
        syncTexts();
        break;
      }
      case "weight": draft.weight = el.value.replace(",", "."); break;
      case "hiddenTime": item.hiddenTime = el.value.replaceAll(",", "."); break;
      case "chance": {
        const items = slot.intentions;
        if (!setPercentage(items, items.indexOf(item), el.value)) item.invalidChance = el.value;
        break;
      }
      case "skipChance": {
        delete slot.skipFromYaml;
        const amount = skipValue(el.value);
        if (amount === null) slot.invalidSkip = el.value;
        else {
          delete slot.invalidSkip;
          slot.skipChance = amount;
        }
        break;
      }
      case "key": rule.key = el.value.replaceAll(",", "."); break;
      case "count": rule.key[index].count = el.value; break;
    }
    refresh();
  }

  function syncTexts() {
    for (const input of root.querySelectorAll("[data-text]")) {
      const { item } = context(input);
      const text = item.text[input.dataset.text] ?? "";
      if (input.value !== text) input.value = text;
    }
  }

  function handleChange(event) {
    const el = event.target;
    const { bind } = el.dataset;
    if (!bind) return;
    const { slot, item, scope, rule } = context(el);
    switch (bind) {
      case "chance":
        if (item.invalidChance === undefined && item.invalidWeight === undefined && validRatio(item.weight)) {
          el.value = percent(state.locale, percentages(slot.intentions)[slot.intentions.indexOf(item)]);
          el.readOnly = slot.intentions.length === 1;
          notify(tr("recalculated", { slot: slot.id }));
        }
        break;
      case "required":
        change(() => {
          slot.required = el.value === "true";
          if (slot.required) {
            slot.skipChance = "";
            delete slot.invalidSkip;
            delete slot.skipFromYaml;
          }
        });
        break;
      case "field":
        for (const id of reviewed) if (id.startsWith(rule.uid + "-")) reviewed.delete(id);
        change(() => Object.assign(rule, createCondition(scope, el.value), {
          uid: rule.uid, source: rule.source, required: rule.required
        }));
        break;
      case "ruleRequired": change(() => rule.required = el.checked); break;
      case "operator":
      case "source": change(() => rule[bind] = el.value); break;
    }
  }

  function closeCategories() {
    query(".category-menu").hidden = true;
    action("categories").setAttribute("aria-expanded", "false");
  }

  root.addEventListener("click", handleClick);
  root.addEventListener("pointerover", event => {
    if (event.pointerType !== "touch" && event.target.matches(tipTargets)) showTooltip(event.target);
  });
  root.addEventListener("pointerout", event => {
    if (event.target.matches(tipTargets)) hideTooltip();
  });
  window.addEventListener("scroll", hideTooltip, true);
  window.addEventListener("resize", hideTooltip);
  root.addEventListener("input", handleInput);
  root.addEventListener("compositionend", event => {
    if (event.target.matches("[data-restricted]")) handleInput(event);
  });
  root.addEventListener("focusout", ({ target }) => {
    if (!target.isConnected || !target.dataset.bind || !target.id) return;
    reviewed.add(target.id);
    editing = null;
    feedback();
  });
  root.addEventListener("change", handleChange);
  document.addEventListener("pointerdown", e => {
    if (!e.target.closest(".category-field")) closeCategories();
  });
  document.addEventListener("keydown", event => {
    if (document.querySelector("dialog[open]")) return;
    if (event.key === "Escape") {
      hideTooltip();
      closeCategories();
    }
    if ((event.ctrlKey || event.metaKey) && !event.altKey) {
      const key = event.code;
      if (key === "KeyZ" || key === "KeyY") {
        event.preventDefault();
        if (key === "KeyY" || event.shiftKey) travel(redo, undo);
        else travel(undo, redo);
      }
    }
    if (event.target.matches('[role="tab"]') && ["ArrowRight","ArrowLeft","Home","End"].includes(event.key)) {
      event.preventDefault();
      const { slot, item } = context(event.target);
      const list = slot.intentions;
      const n = list.indexOf(item) + (event.key === "ArrowRight" ? 1 : -1);
      const index = event.key === "Home" ? 0 : event.key === "End" ? list.length - 1 : (n + list.length) % list.length;
      switchTab(slot, list[index].uid);
    }
  });
  render(!!saved);
}
