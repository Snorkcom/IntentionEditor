import { CATEGORIES, TOKENS, dictionaryItem, getField } from "./catalogs.js";
import { TEXT_FIELDS, REQUIRED_TEXT } from "./constants.js";
import { scenarioId, textReferences, usesField } from "./draft.js";
import { buildOrder, cycleFor } from "./graph.js";
import { validRatio, validWeight } from "./probabilities.js";
import { t } from "./i18n.js";
import { conditionInput, inputs, skipRatio, validInput, validSlotId } from "./input-rules.js";

export { validSlotId };
export const controlId = (object, field) => (object?.uid ?? "scenario") + "-" + field;

export function validateDraft(draft, locale = "ru") {
  const issues = [];
  const slots = draft.slots;
  const byId = new Map(slots.map(s => [s.id, s]));
  const known = new Map();
  let slot;
  let item;
  function issue(code, target, params = {}, severity = "error") {
    issues.push({
      code, target, severity, slot: slot?.uid, item: item?.uid,
      message: t(locale, code === "badTime" && item ? "badHiddenTime" : code, params),
      path: [slot?.id, item && (item.text.name || t(locale, "variant", {n:slot.intentions.indexOf(item)+1}))].filter(Boolean).join(" / ")
    });
  }
  const warn = (code, target, params) => issue(code, target, params, "warning");

  function validateCondition(rule, scope) {
    const target = suffix => controlId(rule, suffix);
    const meta = getField(scope, rule.field);
    if (!meta) return issue("badField", target("field"));
    if (!meta.ops.includes(rule.operator)) issue("badOperator", target("operator"), { op: rule.operator });
    if (scope === "preEntries") {
      const source = byId.get(rule.source);
      if (!source) return issue("badSource", target("source"));
      const cycle = cycleFor(slots, slot.id, source.id, rule);
      if (cycle) issue("cycle", target("source"), { path: cycle.join(" → ") });
      if (source.required === false) warn("optionalRef", target("source"), { id: source.id });
      if (rule.explicitKey !== undefined) warn("explicitKey", target("source"));
      return;
    }
    const key = rule.key;
    function checkCount(value, dest, field) {
      const profile = conditionInput(meta);
      if (!validInput(profile, value)) issue("badInt", dest, {
        field, min: profile.min.toLocaleString(locale), max: profile.max.toLocaleString(locale)
      });
    }
    function checkId(id, dest = target("key")) {
      if (!id?.trim()) issue("needValue", dest);
      else if (!dictionaryItem(meta.dict, id)) warn("unknownId", dest, { id });
    }
    switch (meta.type) {
      case "list":
        if (!key.length) issue("needValue", target("key"));
        key.forEach(id => checkId(id));
        break;
      case "id":
        checkId(key);
        break;
      case "map": {
        const jobs = new Set();
        if (!key.length) issue("needValue", target("key"));
        key.forEach(({job, count}, i) => {
          checkId(job, target("job" + i));
          if (jobs.has(job)) issue("duplicateJob", target("job" + i));
          jobs.add(job);
          checkCount(count, target("count" + i), dictionaryItem(meta.dict, job)?.labels[locale] || job || meta[locale]);
        });
        break;
      }
      case "int":
        checkCount(key, target("key"), meta[locale]);
        break;
      case "duration":
        if (!validInput(conditionInput(meta), key)) issue("badTime", target("key"));
        break;
    }
  }

  if (!draft.title.trim()) issue("needTitle", "scenario-title");
  if (!Object.hasOwn(CATEGORIES, draft.category)) issue("badCategory", "scenario-category");
  if (!validWeight(draft.weight)) issue("badWeight", "scenario-weight");
  const id = scenarioId(draft);
  if (!validSlotId(id) || draft.otherIds.includes(id)) issue("duplicateId", "scenario-id", { id });
  if (slots[0]?.id !== "owner") issue("needOwner", "scenario-title");
  for (const rule of draft.globalEntries) validateCondition(rule, "globalEntries");

  for (slot of slots) {
    if (slot.pendingId !== undefined || !validSlotId(slot.id) || slots.some(s => s !== slot && s.id === slot.id))
      issue("badSlot", controlId(slot, "id"));
    if (slot.id === "owner" && slot.required !== true) issue("needOwner", controlId(slot, "required"));
    if (slot.invalidSkip !== undefined && slot.skipFromYaml)
      issue("badSkipImport", controlId(slot, "skipChance"), { value: slot.invalidSkip });
    else if (slot.invalidSkip !== undefined || (slot.skipChance !== "" && (slot.required !== false || !validInput(skipRatio, slot.skipChance))))
      issue("badSkip", controlId(slot, "skipChance"));
    if (!slot.intentions.length) issue("emptySlot", controlId(slot, "add"));
    for (const rule of slot.entries) validateCondition(rule, "entries");
    for (const rule of slot.preEntries) validateCondition(rule, "preEntries");

    for (item of slot.intentions) {
      if (item.invalidWeight !== undefined || !validRatio(item.weight))
        issue("badChance", controlId(item, "chance"), { value: item.invalidWeight ?? item.weight });
      else if (item.invalidChance !== undefined) issue("badPercentage", controlId(item, "chance"));
      if (!validInput(inputs.hiddenTime, item.hiddenTime))
        issue("badTime", controlId(item, "hiddenTime"));
      if (item.keys.name === item.keys.description) warn("sameKey", controlId(item, "description"));
      for (const field of TEXT_FIELDS) {
        const text = item.text[field];
        const target = controlId(item, field);
        const key = item.keys[field];
        if (text === null) {
          warn("needFtl", target, { key });
          continue;
        }
        if (REQUIRED_TEXT.includes(field) && !text.trim())
          issue("needText", target, { field: t(locale, field) });
        if (!usesField(item, field)) continue;
        if (known.has(key) && known.get(key) !== text) issue("ftlConflict", target, { key });
        known.set(key, text);
        if (/[{}]/.test(text.replace(/\{[^{}]*\}/g, ""))) issue("badBraces", target);
        for (const ref of textReferences(text)) {
          const linked = byId.get(ref.slot);
          if (!linked || !Object.hasOwn(TOKENS, ref.field)) issue("badToken", target, { token: ref.value });
          else if (linked !== slot && linked.required === false) warn("optionalRef", target, { id: linked.id });
        }
      }
    }
    item = undefined;
  }
  const errors = issues.filter(i => i.severity === "error");
  const warnings = issues.filter(i => i.severity === "warning");
  const canYaml = !errors.length;
  return { issues, errors, warnings, canYaml, canFtl: canYaml && !issues.some(i => i.code === "needFtl"),
    slotBuildOrder: buildOrder(slots) };
}
