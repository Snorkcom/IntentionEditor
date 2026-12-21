import { Document } from "yaml";
import { TEXT_FIELDS, standardOocLocale } from "./constants.js";
import { getField } from "./catalogs.js";
import { allVariants, scenarioId, syncFtlKeys, usesField } from "./draft.js";
import { exportWeights } from "./probabilities.js";
import { conditionInput, hasNonFinite, inputs, readNumber, skipRatio, validInput } from "./input-rules.js";

// Resolve shared keys only for export. Each tab keeps its own editable copy.
function exportKeys(draft) {
  const used = new Set(draft.reserved);
  const items = allVariants(draft);
  const shared = new Map();
  const imported = new Map();
  for (const item of items) {
    const locale = standardOocLocale(item.text.infoOOC);
    if (!locale) continue;
    const key = item.keys.infoOOC;
    // Loading a standard text must not silently rename an existing YAML reference.
    if (item.locked && !item.translatedName && item.originalKeys?.includes(key)) {
      imported.set(item, key);
      if (!shared.has(locale)) shared.set(locale, key);
    } else used.delete(key);
  }
  for (const item of items) {
    for (const field of TEXT_FIELDS) {
      if (field !== "infoOOC" || !standardOocLocale(item.text[field])) used.add(item.keys[field]);
    }
  }
  for (const item of items) {
    const locale = standardOocLocale(item.text.infoOOC);
    if (!locale || shared.has(locale)) continue;
    const base = `intentions-${scenarioId(draft).slice(0, 100)}-ooc-info-${locale}`;
    let key = base;
    for (let n = 2; used.has(key); n++) key = base + "-" + n;
    shared.set(locale, key);
  }
  return (item, field) => field === "infoOOC"
    ? imported.get(item) ?? shared.get(standardOocLocale(item.text[field])) ?? item.keys[field]
    : item.keys[field];
}

function scenarioYaml(draft, keyFor) {
  // The preview can be requested for an incomplete draft or outside the UI.
  // Never serialize a partial document or replace an invalid number with zero.
  let invalid = false;
  function number(profile, raw) {
    const value = readNumber(profile, raw);
    if (value === null) invalid = true;
    return value;
  }
  const doc = new Document();
  const tagged = (tag, fields) => {
    const node = doc.createNode(fields);
    node.tag = "!type:" + tag;
    return node;
  };
  function condition(rule, scope) {
    const fields = { operator: rule.operator };
    if (!rule.required) fields.required = false;
    const meta = getField(scope, rule.field);
    if (scope === "preEntries") {
      if (hasNonFinite(rule.explicitKey)) invalid = true;
      if (rule.explicitKey !== undefined) fields.key = rule.explicitKey;
    } else if (meta?.type === "map") {
      fields.key = Object.fromEntries(rule.key.map(row => ["Job" + row.job, number(conditionInput(meta), row.count)]));
    } else if (meta?.type === "duration") {
      if (!validInput(conditionInput(meta), rule.key)) invalid = true;
      else fields.key = rule.key.replaceAll(",", ".");
    } else {
      fields.key = meta?.type === "int" ? number(conditionInput(meta), rule.key) : rule.key;
    }
    return tagged(rule.field, fields);
  }

  const scenario = {
    type: "intentionScenario", id: scenarioId(draft),
    category: draft.category, weight: number(inputs.weight, draft.weight)
  };
  if (draft.globalEntries.length)
    scenario.globalEntries = draft.globalEntries.map(rule => condition(rule, "globalEntries"));

  const sources = new Map();
  for (const target of draft.slots) {
    for (const rule of target.preEntries) {
      if (!sources.has(rule.source)) sources.set(rule.source, new Map());
      const groups = sources.get(rule.source);
      if (!groups.has(target.id)) groups.set(target.id, []);
      groups.get(target.id).push(condition(rule, "preEntries"));
    }
  }

  scenario.members = Object.fromEntries(draft.slots.map(slot => {
    const member = {};
    if (slot.invalidSkip !== undefined || (slot.skipChance !== "" && slot.required !== false)) invalid = true;
    if (slot.id !== "owner") {
      if (slot.required !== null) member.required = slot.required;
      if (!slot.required && slot.skipChance !== "") member.skipChance = number(skipRatio, slot.skipChance);
    }
    const weights = exportWeights(slot.intentions);
    if (!weights) invalid = true;
    member.intentions = slot.intentions.map((item, index) => {
      const fields = {};
      for (const field of TEXT_FIELDS) {
        if (usesField(item, field)) fields[field] = keyFor(item, field);
      }
      if (slot.id !== "owner") fields.primary = false;
      if (item.invalidWeight !== undefined || item.invalidChance !== undefined) invalid = true;
      if (item.explicitWeight && weights) fields.weight = weights[index];
      if (!validInput(inputs.hiddenTime, item.hiddenTime)) invalid = true;
      else if (item.hiddenTime) fields.hiddenTime = item.hiddenTime.replaceAll(",", ".");
      return tagged("Intention", fields);
    });
    if (slot.entries.length) member.entries = slot.entries.map(rule => condition(rule, "entries"));
    if (sources.has(slot.id)) member.preEntries = Object.fromEntries(sources.get(slot.id));
    return [slot.id, member];
  }));
  if (invalid) return null;
  doc.contents = doc.createNode([scenario]);
  return `# scenario-title: ${draft.title.replace(/[\r\n]/g, " ")}\n${doc.toString({ lineWidth: 0 })}`;
}

function ftlText(draft, keyFor) {
  const id = scenarioId(draft);
  const seen = new Set();
  const blocks = [];
  for (const slot of draft.slots) {
    slot.intentions.forEach((item, index) => {
      const lines = [];
      for (const field of TEXT_FIELDS) {
        const key = keyFor(item, field);
        if (!usesField(item, field) || seen.has(key) || !item.text[field]?.trim()) continue;
        seen.add(key);
        const value = item.text[field].replace(/\r\n?/g, "\n");
        lines.push(value.includes("\n")
          ? key + " =\n" + value.split("\n").map(line => "    " + line).join("\n")
          : key + " = " + value);
      }
      if (lines.length) blocks.push([`# ${id} / ${slot.id} / ${index + 1}`, ...lines].join("\n"));
    });
  }
  return blocks.join("\n\n") + "\n";
}

export function buildExportArtifacts(draft) {
  const scenario = scenarioId(draft);
  // A standalone export may be requested before the form has refreshed.
  draft = structuredClone(draft);
  syncFtlKeys(draft);
  const id = scenario.replace(/[^a-zA-Z0-9_-]/g, "_");
  const keyFor = exportKeys(draft);
  return {
    scenario: { filename: `intention_scenarios.${id}.yml`, content: scenarioYaml(draft, keyFor) },
    ftl: { filename: `intentions.${id}.ftl`, content: ftlText(draft, keyFor) }
  };
}
