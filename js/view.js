import { APP_TITLE, APP_VERSION, TEXT_FIELDS, standardOocLocale } from "./constants.js";
import { GLOBAL_FIELDS, MEMBER_FIELDS, OPERATORS, CATEGORIES, dictionaryItem, getField } from "./catalogs.js";
import { allVariants } from "./draft.js";
import { percentages, validRatio } from "./probabilities.js";
import { controlId } from "./validation.js";
import { cycleFor } from "./graph.js";
import { escapeHtml as esc } from "./utils.js";
import { getLocalizedText, t } from "./i18n.js";
import { chanceInput, conditionInput, decimalText, inputs, skipText } from "./input-rules.js";

export function option(value, label, selected, disabled = false, tip = "") {
  return `<option value="${esc(value)}" ${value === selected ? "selected" : ""} ${disabled ? "disabled" : ""} title="${esc(tip)}">${esc(label)}</option>`;
}

export function button(action, label, data = "", style = "") {
  return `<button type="button" class="${style}" data-action="${action}" ${data}>${esc(label)}</button>`;
}

function help(text) {
  return text ? `<span class="help-icon" tabindex="0" aria-label="${esc(text)}" data-tooltip="${esc(text)}">?</span>` : "";
}

export function field(id, label, content, tip = "", actions = "") {
  return `<div class="field"><div class="field-label"><label for="${id}">${esc(label)}</label>${help(tip)}${actions}</div>${content}</div>`;
}

function input(id, bind, value, attrs = "") {
  return `<input id="${id}" data-bind="${bind}" value="${esc(value)}" autocomplete="off" ${attrs}>`;
}

function select(id, bind, content, attrs = "") {
  return `<select id="${id}" data-bind="${bind}" ${attrs}>${content}</select>`;
}

export function tabLabel(locale, item, index) {
  return item.text.name?.trim() || t(locale, "variant", { n: index + 1 });
}

export function errorHint(locale, errors, scope) {
  if (!errors.length) return "";
  const lines = [t(locale, "errors")];
  const limit = 3;
  for (const issue of errors.slice(0, limit)) {
    const path = scope === "slot" && issue.item ? issue.path + " – " : "";
    lines.push("• " + path + issue.message);
  }
  if (errors.length > limit) lines.push(t(locale, "moreErrors", { n: errors.length - limit }));
  return lines.join("\n");
}

const errorBadge = '<span class="error-count" role="img" title="" hidden></span>';

export function percent(locale, n) {
  return n.toLocaleString(locale, { maximumFractionDigits: 2 });
}

export function editorView(state) {
  const { draft, locale, collapsed, validation } = state;
  const tr = (key, params) => t(locale, key, params);
  const uses = new Map();
  for (const item of allVariants(draft)) {
    for (const key of Object.values(item.keys)) uses.set(key, (uses.get(key) ?? 0) + 1);
  }

  function header() {
    return `<header class="app-topbar">
      <div class="brand-row"><strong>${APP_TITLE}</strong><small class="version">v${APP_VERSION}</small></div>
      <div class="topbar-actions">
        <button type="button" class="settings-trigger" data-action="settings" aria-haspopup="dialog">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
            <path d="M3 6h3m5 0h10M3 12h10m5 0h3M3 18h3m5 0h10"/>
            <circle cx="8.5" cy="6" r="2.5"/><circle cx="15.5" cy="12" r="2.5"/><circle cx="8.5" cy="18" r="2.5"/>
          </svg>${tr("settings")}
        </button>
        ${["undo", "redo"].map((key,i) => button(key, i ? "↷" : "↶", `title="${tr(key)}" aria-label="${tr(key)}"`, "icon")).join("")}
        ${button("import", tr("import"), "", "button-prominent")}
        ${button("reset", tr("reset"))}
      </div>
    </header>`;
  }

  function restricted(id, label, bind, value, profile = inputs[bind], attrs = "") {
    const { example, unit, kind, mode } = profile;
    const placeholder = bind === "hiddenTime" ? tr("immediately") : example === undefined ? "" :
      tr("exampleValue", { value: example.toLocaleString(locale) });
    let hint = typeof profile.hint === "string" ? tr(profile.hint) : getLocalizedText(locale, profile.hint);
    if (kind === "duration") hint += "\n\n" + tr("timeUnits");
    const control = input(id, bind, typeof value === "number" ? decimalText(value) : value,
      `data-restricted inputmode="${mode}" placeholder="${esc(placeholder)}" ${attrs}`);
    const suffix = unit ? `<span aria-hidden="true" data-unit="${unit}">${unit === "%" ? "%" : ""}</span>` : "";
    const note = kind === "duration" || bind === "skipChance"
      ? `<small id="${id}-note" data-note hidden></small>` : "";
    return field(id, tr(label), `<div class="input-wrap">${control}${suffix}</div>${note}`, hint);
  }

  function scenario() {
    const category = Object.hasOwn(CATEGORIES, draft.category) ? CATEGORIES[draft.category] : null;
    const picker = `<div class="category-field">
      <button class="category-trigger" id="scenario-category" data-action="categories" aria-expanded="false">
        <strong>${esc(category?.title[locale] ?? draft.category)}</strong>
      </button>
      <div class="category-menu" hidden>${Object.entries(CATEGORIES).map(([id, entry]) =>
        `<button class="category-option ${id === draft.category ? "is-active" : ""}" data-action="category" data-value="${id}">
         <strong>${entry.title[locale]}</strong><span>${entry.description[locale]}</span></button>`).join("")}</div>
      </div><small>${category?.description[locale] ?? tr("badCategory")}</small>`;
    return `<section class="editor-section scenario-section">
      <div class="section-header"><h2>${tr("scenario")}</h2></div>
      <div class="scenario-fields">
        ${field("scenario-title", tr("title"), input("scenario-title", "title", draft.title,
          `placeholder="${tr("titleExample")}" aria-describedby="scenario-title-note" ${draft.fixedId ? "readonly" : ""}`) +
          titlePreview(), tr("titleHint"), draft.fixedId ? button("edit-title", tr("editTitle"), "", "compact") : "")}
        ${field("scenario-category", tr("category"), picker)}
        ${restricted("scenario-weight", "weight", "weight", draft.weight)}
      </div>
      ${validation.issues.some(i => i.code === "duplicateId") ? button("regenerate", tr("generateId"), 'id="scenario-id"') : ""}
      <details class="round" ${state.roundOpen ? "open" : ""}>
        <summary>${tr("globalEntries")} <span class="count">${draft.globalEntries.length}</span></summary>
        ${conditions(null, "globalEntries")}
      </details>
    </section>`;
  }

  function conditions(slot, scope) {
    const rules = (slot || draft)[scope];
    const comparison = scope === "preEntries";
    const name = comparison ? "addCompare" : "addRule";
    const data = comparison && draft.slots.length < 2 ? "disabled" : "";
    return `<div class="conditions" data-scope="${scope}">
      <div class="rule-header">
        ${slot ? `<h4>${tr(scope)} ${help(tr(scope + "Hint"))}</h4>` : `<small>${tr("globalEntriesHint")}</small>`}
        ${button("add-rule", "+ " + tr(name), data, "small-button")}
      </div>
      ${rules.map(rule => condition(slot, scope, rule)).join("")}
    </div>`;
  }

  function condition(slot, scope, rule) {
    const id = key => controlId(rule, key);
    const fields = scope === "globalEntries" ? GLOBAL_FIELDS : MEMBER_FIELDS;
    const meta = getField(scope, rule.field);
    const types = Object.entries(fields).map(([key, def]) => option(key, def[locale], rule.field)).join("");
    const operators = meta.ops.map(op => {
      const entry = OPERATORS[op];
      return option(op, entry.symbol || entry[locale], rule.operator, false, entry[locale]);
    }).join("");
    const selected = Object.hasOwn(OPERATORS, rule.operator) ? OPERATORS[rule.operator][locale] : "";
    const bad = meta.ops.includes(rule.operator) ? "" : option(rule.operator, rule.operator || "–", rule.operator);
    function dictionary(key, value, attrs = "") {
      const label = dictionaryItem(meta.dict, value)?.labels[locale] ?? value;
      return button("dictionary", label || tr("choose"), `id="${id(key)}" data-dict="${meta.dict}" ${attrs}`, "searchable-trigger");
    }
    let argument;
    if (scope === "preEntries") {
      const choices = draft.slots.map(other => {
        const cycle = cycleFor(draft.slots, slot.id, other.id, rule);
        const reason = cycle ? tr("cycle", { path: cycle.join(" → ") }) : "";
        return option(other.id, other.id + (cycle ? " ⟲" : ""), rule.source, !!cycle, reason);
      }).join("");
      const missing = draft.slots.some(s => s.id === rule.source) ? "" : option("", rule.source || tr("choose"), "");
      argument = field(id("source"), tr("source"), select(id("source"), "source", missing + choices), tr("preEntriesHint"));
    } else if (meta.type === "list") {
      argument = field(id("key"), tr("value"), dictionary("key", "") +
        `<div class="chips">${rule.key.map((value, i) => button("remove-value",
          (dictionaryItem(meta.dict, value)?.labels[locale] ?? value) + " ×",
          `data-index="${i}" title="${esc(value)}"`, "chip")).join("")}</div>`, tr("listHint"));
    } else if (meta.type === "map") {
      argument = rule.key.map((row, i) => `<div class="crew-row">
        ${field(id("job"+i), tr("job"), dictionary("job"+i, row.job, `data-index="${i}"`), tr("dictionaryHint"))}
        ${restricted(id("count"+i), "count", "count", row.count, conditionInput(meta), `data-index="${i}"`)}
        ${button("remove-job", "×", `data-index="${i}" aria-label="${tr("delete")}"`)}
      </div>`).join("") + button("add-job", "+ " + tr("addJob"), `id="${id("key")}"`, "small-button");
    } else {
      argument = meta.dict ? field(id("key"), tr("value"), dictionary("key", rule.key), tr("dictionaryHint"))
        : restricted(id("key"), "value", "key", rule.key, conditionInput(meta));
    }
    return `<div class="condition" data-rule="${rule.uid}">
      <div class="condition-line">
        ${field(id("field"), tr("field"), select(id("field"), "field", types))}
        ${field(id("operator"), tr("operator"), select(id("operator"), "operator", bad + operators, `title="${selected}"`))}
        ${button("remove-rule", "×", `title="${tr("delete")}" aria-label="${tr("delete")}"`, "danger")}
      </div>
      ${argument}
      ${slot ? `<label class="inline"><input type="checkbox" data-bind="ruleRequired" ${rule.required ? "checked" : ""}> ${tr("ruleRequired")} ${help(tr("ruleHint"))}</label>` : ""}
    </div>`;
  }

  function settings(slot, owner) {
    const id = key => controlId(slot, key);
    const req = slot.required === null ? "" : String(slot.required);
    const skip = slot.invalidSkip ?? skipText(slot.skipChance);
    return `<div class="slot-settings">
      <h3>${tr("member")}</h3>
      <div class="slot-fields">
        ${owner ? `<small>${tr("ownerHint")}</small>` : restricted(id("id"), "slotId", "slotId", slot.pendingId ?? slot.id)}
        ${!owner || !slot.required ? field(id("required"), tr("required"), select(id("required"), "required",
          (req === "" ? option("", tr("unspecified"), req) : "") + option("true", tr("yes"), req) + option("false", tr("no"), req, owner)), tr("requiredHint")) : ""}
        ${slot.required === false && !owner || skip !== "" || slot.invalidSkip !== undefined
          ? restricted(id("skipChance"), "skipChance", "skipChance", skip) : ""}
        ${conditions(slot, "entries")}${conditions(slot, "preEntries")}
      </div>
    </div>`;
  }

  function titlePreview(item) {
    const translated = item ? item.translatedName : draft.fixedId && allVariants(draft).every(i => i.translatedName);
    const hint = locale === "ru" && !translated ? tr("translateNote") : "";
    return `<small class="title-preview" id="${item ? controlId(item, "name") : "scenario-title"}-note">
      ${item ? "FTL" : "ID"} · <code data-preview-id="${item?.uid ?? "scenario"}"></code>
      ${item ? "" : tr("titleNote")} ${hint}</small>`;
  }

  function textControl(item, key) {
    const id = controlId(item, key);
    const value = item.text[key];
    const locked = key === "name" && item.locked;
    const attrs = `${locked ? "readonly" : ""} ${key === "name" ? `aria-describedby="${id}-note"` : ""} data-text="${key}" placeholder="${esc(tr(value === null ? "missing" : key + "Example"))}"`;
    const single = ["name", "author"].includes(key) && !value?.includes("\n");
    const control = single ? input(id, "text", value, attrs) :
      `<textarea id="${id}" data-bind="text" ${attrs} rows="${key === "description" ? 4 : 2}">${esc(value)}</textarea>`;
    const count = key === "infoOOC" && standardOocLocale(value) ? 1 : uses.get(item.keys[key]);
    const actions = `<div class="text-tools">
      ${locked ? button("edit-title", tr("editTitle"), "", "compact") : ""}
      ${!locked && count > 1 ? button("detach", tr("shared", { n: count }), `data-field="${key}" title="${tr("detach")}"`, "compact") : ""}
      ${key === "infoOOC" ? button("default", tr("standard"), "", "compact") : ""}
      ${key === "description" || key === "infoMaterials"
        ? button("token", "{ … }", `data-field="${key}" title="${tr("insert")}" aria-label="${tr("insert")}"`, "compact token")
        : ""}
    </div>`;
    return field(id, tr(key) + (["name", "description"].includes(key) ? " *" : ""), control + (key === "name" ? titlePreview(item) : ""), "", actions);
  }

  function tabs(slot) {
    const items = slot.intentions;
    const amounts = percentages(items);
    const active = items.find(i => i.uid === slot.active);
    const id = key => controlId(active, key);
    return `<div class="intentions" data-active="${active.uid}">
      <div class="tabs-row">
        <div class="tabs" role="tablist" aria-label="${esc(slot.id)}">
          ${items.map((item, index) => {
            const label = tabLabel(locale, item, index);
            const current = item === active;
            return `<div class="tab ${current ? "current" : ""}" data-tab="${item.uid}">
              <button data-action="tab" id="tab-${item.uid}" role="tab" aria-selected="${current}" tabindex="${current ? 0 : -1}"
                aria-controls="panel-${slot.uid}" title="${esc(label)}">
                <span class="tab-name">${esc(label)}</span>
                <b title="" data-tab-hint="${esc(tr("tabChance"))}">${percent(locale, amounts[index])}%</b>${errorBadge}
              </button>${items.length > 1 ? button("remove-variant", "×", `aria-label="${tr("delete")} · ${esc(label)}"`, "close-tab") : ""}
            </div>`;
          }).join("")}
        </div>
        ${button("add-variant", "+", `id="${controlId(slot,"add")}" title="${tr("addVariant")}" aria-label="${tr("addVariant")}"`, "icon")}
      </div>
      <div class="variant" role="tabpanel" id="panel-${slot.uid}" aria-labelledby="tab-${active.uid}">
        ${TEXT_FIELDS.map(key => textControl(active, key)).join("")}
        <div class="field-grid two">
          ${restricted(id("chance"), "chance", "chance",
            active.invalidChance ?? (active.invalidWeight !== undefined || !validRatio(active.weight)
              ? "" : percent(locale, amounts[items.indexOf(active)])), chanceInput(items.length),
            items.length === 1 && validRatio(active.weight) && active.invalidWeight === undefined &&
              active.invalidChance === undefined ? "readonly" : "")}
          ${restricted(id("hiddenTime"), "hiddenTime", "hiddenTime", active.hiddenTime)}
        </div>
      </div>
    </div>`;
  }

  function member(slot, index) {
    const closed = collapsed.has(slot.uid);
    return `<section class="editor-section slots-section" data-slot="${slot.uid}">
      <div class="slot-header">
        <button data-action="collapse" aria-expanded="${!closed}" title="${tr(closed ? "expand" : "collapse")}">
          <span aria-hidden="true">${closed ? "▸" : "▾"}</span>
          <svg class="heading-icon" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="7" r="4"/>
            <path d="M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2"/>
          </svg>
          ${tr(index ? "slot" : "owner")} <code>${esc(slot.id)}</code>
          ${errorBadge}
        </button>
        ${index ? button("remove-slot", tr("delete"), "", "danger") : ""}
      </div>
      <div class="slot-intention-pair" ${closed ? "hidden" : ""}>
        ${settings(slot, !index)}
        <h3 class="intentions-title">
          <svg class="heading-icon" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="3" y="7" width="15" height="14" rx="2"/>
            <path d="M7 3h12a2 2 0 0 1 2 2v12M7 12h7m-7 4h4"/>
          </svg>
          ${tr("intentions")}
        </h3>
        ${tabs(slot)}
      </div>
    </section>`;
  }

  return `<div class="shell">${header()}<main class="layout">
    ${scenario()}
    ${draft.slots.map(member).join("")}
    ${button("add-slot", "+ " + tr("addSlot"), "", "button-prominent add-member")}
    <section class="editor-section validation-section"></section>
    <section class="editor-section export-section"></section>
  </main></div>`;
}

export function checksView(validation, locale) {
  const { errors, warnings, issues, slotBuildOrder } = validation;
  const tr = key => t(locale, key);
  return `<div class="section-header"><h2>${tr("validation")}</h2>
      <div class="button-row"><span class="pill">${tr("errors")} · ${errors.length}</span>
        <span class="pill">${tr("warnings")} · ${warnings.length}</span></div></div>
    ${slotBuildOrder.length ? `<p>${tr("order")} · ${esc(slotBuildOrder.join(" → "))}</p>` : ""}
    <div class="issues-list">${issues.map((issue, i) =>
      `<button class="issue issue-${issue.severity}" data-action="jump" data-index="${i}">
        <strong>${esc(issue.path || tr("scenario"))}</strong><span>${esc(issue.message)}</span><b>↗</b></button>`
    ).join("") || `<div class="issue issue-ok">${tr("ok")}</div>`}</div>`;
}

export function exportView(artifacts, validation, locale) {
  const tr = key => t(locale, key);
  return `<div class="section-header"><h2>${tr("export")}</h2>${locale === "ru" ? `<div class="translate-tools">
      <button type="button" class="button-prominent" data-action="translate" aria-describedby="translate-hint">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M2 5h12M8 2v3m4 0c-1 5-4 9-9 12M5 8c1 3 3 5.5 6 7.5M12 22l5-12 5 12m-8.5-4h7"/>
        </svg>${esc(tr("translate"))}
      </button>
      <span class="help-icon" tabindex="0" role="img" aria-label="${esc(tr("translateHint"))}"
        data-tooltip="${esc(tr("translateHint"))}">i</span>
      <span id="translate-hint" hidden>${esc(tr("translateHint"))}</span>
    </div>` : `<small>${tr("onlyOne")}</small>`}</div>
    <div class="preview-grid">${Object.entries(artifacts).map(([key, artifact]) => {
      const attrs = `data-kind="${key}" ${artifact.content !== null && (key === "ftl" ? validation.canFtl : validation.canYaml) ? "" : "disabled"}`;
      return `<div class="field"><strong>${key === "scenario" ? "YAML" : "FTL"}</strong>
        <code>${esc(artifact.filename)}</code><div class="button-row">${button("copy",tr("copy"),attrs)}${button("download",tr("download"),attrs,"button-prominent")}</div>
        <textarea id="preview-${key}" readonly spellcheck="false" aria-label="${key}">${esc(artifact.content ?? tr("previewBlocked"))}</textarea></div>`;
    }).join("")}</div>`;
}
