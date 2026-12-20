import { isMap, isSeq, isScalar, LineCounter, parseDocument } from "yaml";
import { DEFAULT_WEIGHT, TEXT_FIELDS } from "./constants.js";
import { blankSlot, createEmptyDraft, createIntention, allVariants, randomCode, restoreMissingKeys } from "./draft.js";
import { getField, OPERATORS } from "./catalogs.js";
import { t } from "./i18n.js";
import { validWeight } from "./probabilities.js";
import { hasNonFinite, readNumber, skipRatio } from "./input-rules.js";

export function parseFtl(text, locale = "ru") {
  const messages = new Map();
  let current;
  const lines = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  function finish() {
    if (!current) return;
    const { key, parts } = current;
    while (parts.length && !parts.at(-1).trim()) parts.pop();
    const value = parts.join("\n");
    if (messages.has(key) && messages.get(key) !== value)
      throw Error(`FTL · ${current.line} · ${t(locale, "ftlConflict", { key })}`);
    messages.set(key, value);
  }
  for (const [index, raw] of lines.entries()) {
    if (raw.startsWith("#")) continue;
    const match = /^([a-zA-Z][\w-]*)\s*=[ \t]?(.*)$/.exec(raw);
    if (match) {
      finish();
      current = { key: match[1], line: index + 1, parts: match[2] ? [match[2]] : [] };
    } else if (current && (/^[ \t]/.test(raw) || !raw.trim())) {
      current.parts.push(raw.replace(/^[ \t]{1,4}/, ""));
    } else if (raw.trim()) {
      throw Error(`FTL · ${index + 1} · ${t(locale, "badFtl")}`);
    }
  }
  finish();
  return messages;
}

export function attachFtl(draft, messages, replace = false) {
  draft.reserved = [...new Set([...draft.reserved, ...messages.keys()])];
  let count = 0;
  for (const item of allVariants(draft)) {
    for (const field of TEXT_FIELDS) {
      // A regenerated key may also occur elsewhere in the original FTL.
      const source = item.pending?.[field];
      const key = messages.has(source) ? source : item.keys[field];
      if (messages.has(key) && (replace || item.text[field] === null)) {
        if (key === item.keys[field]) item.autoCode = null;
        item.text[field] = messages.get(key);
        if (item.pending) delete item.pending[field];
        count++;
      }
    }
  }
  return count;
}

// Read only literal YAML data. Keep tags and locations separate from user keys.
const tag = Symbol("tag");
const line = Symbol("line");
function decode(node, counter, locale, depth = 0) {
  if (!node) return null;
  const pos = counter.linePos(node.range[0]).line;
  if (depth > 32 || (node.tag && (!isMap(node) || !/^!type:\w+$/.test(node.tag))))
    throw Error(`YAML · ${pos} · ${t(locale, "badShape")}`);
  if (isScalar(node)) return node.value;
  const child = n => decode(n, counter, locale, depth + 1);
  if (isSeq(node)) return node.items.map(child);
  if (!isMap(node)) throw Error(`YAML · ${pos} · ${t(locale, "badShape")}`);
  const object = Object.create(null);
  object[tag] = node.tag?.slice(6);
  object[line] = pos;
  for (const pair of node.items) {
    if (!isScalar(pair.key) || typeof pair.key.value !== "string")
      throw Error(`YAML · ${pos} · ${t(locale, "badShape")}`);
    object[pair.key.value] = child(pair.value);
  }
  return object;
}

export function readScenarios(files, locale = "ru") {
  const result = [];
  const reserved = new Set();
  const counts = new Map();
  for (const { name, text } of files) {
    const counter = new LineCounter();
    const doc = parseDocument(text, { lineCounter: counter, prettyErrors: false, resolveKnownTags: false });
    if (doc.errors.length) {
      const error = doc.errors[0];
      throw Error(`${name} · ${counter.linePos(error.pos[0]).line} · ${error.message}`);
    }
    if (!isSeq(doc.contents)) throw Error(`${name} · ${t(locale, "onlyNew")}`);
    for (const node of doc.contents.items) {
      const raw = decode(node, counter, locale);
      if (raw?.type !== "intentionScenario") throw Error(`${name} · ${raw?.[line] ?? "?"} · ${t(locale, "onlyNew")}`);
      const title = node.commentBefore?.match(/^\s*(?:scenario|editor)-title:\s*(.+)$/m)?.[1]?.trim();
      const id = raw.id;
      counts.set(id, (counts.get(id) ?? 0) + 1);
      for (const member of Object.values(raw.members ?? {})) {
        if (Array.isArray(member?.intentions)) {
          for (const item of member.intentions) {
            for (const field of TEXT_FIELDS) if (typeof item?.[field] === "string") reserved.add(item[field]);
          }
        }
      }
      result.push({ name, raw, id, title, line: raw[line] });
    }
  }
  if (!result.length) throw Error(t(locale, "onlyNew"));
  for (const entry of result) entry.duplicate = counts.get(entry.id) > 1;
  return { entries: result, reserved: [...reserved], duplicates: [...counts].filter(([,n]) => n > 1).map(([id]) => id) };
}

// Build a temporary candidate for preview. The current draft is never mutated.
export function importScenario(bundle, index, messages = new Map(), locale = "ru") {
  const record = bundle.entries[index];
  const { raw } = record;
  const repairs = [];
  const problem = (node, message) => `${record.name} · ${node?.[line] ?? record.line} · ${message}`;
  function check(valid, node, key = "") {
    if (!valid) throw Error(problem(node, t(locale, "badShape") + " " + key));
  }
  function object(node, fields) {
    check(node && typeof node === "object" && !Array.isArray(node), node);
    if (fields) {
      for (const key of Object.keys(node)) check(fields.includes(key), node, key);
    }
  }
  function list(value, node) {
    if (value === undefined) return [];
    check(Array.isArray(value), node);
    return value;
  }
  // Keep malformed scalars editable and JSON-safe. A quoted number must
  // remain distinguishable from a YAML number until the user corrects it.
  function numeric(node, key) {
    const value = node[key];
    check(value === null || ["string", "number"].includes(typeof value), node, key);
    if (typeof value === "string")
      return /^[\d.,]*$/.test(value) ? JSON.stringify(value) : value;
    if (value === null) return "null";
    if (Number.isFinite(value)) return value;
    return Number.isNaN(value) ? ".nan" : value < 0 ? "-.inf" : ".inf";
  }
  function condition(node, scope) {
    object(node, ["operator", "key", "required", ...(scope === "preEntries" ? ["slot"] : [])]);
    const field = node[tag];
    const meta = getField(scope, field);
    check(meta, node, "!type:" + field);
    check(node.required === undefined || typeof node.required === "boolean", node, "required");
    let operator = String(node.operator ?? "");
    const corrected = Object.keys(OPERATORS).find(op => op.toLowerCase() === operator.toLowerCase());
    if (corrected && corrected !== operator) {
      repairs.push(problem(node, operator + " → " + corrected));
      operator = corrected;
    }
    const rule = { uid: randomCode(), field, operator, required: node.required ?? true, source: "", key: "" };
    if (scope === "preEntries") {
      if (node.key !== undefined) {
        check(!hasNonFinite(node.key), node, "key");
        rule.explicitKey = node.key;
      }
    } else if (meta.type === "list") {
      rule.key = list(node.key, node);
      check(rule.key.every(id => typeof id === "string"), node, "key");
    } else if (meta.type === "map") {
      object(node.key);
      rule.key = Object.keys(node.key).map(job => {
        check(job.startsWith("Job"), node, job);
        return { job: job.slice(3), count: numeric(node.key, job) };
      });
    } else if (meta.type === "int") {
      rule.key = node.key === undefined ? "" : numeric(node, "key");
    } else if (meta.type === "duration" && typeof node.key === "number") {
      rule.key = String(numeric(node, "key"));
    } else {
      check(node.key === undefined || typeof node.key === "string", node, "key");
      rule.key = node.key ?? "";
    }
    return rule;
  }

  object(raw, ["type", "id", "category", "weight", "members", "globalEntries"]);
  check(raw.id === undefined || typeof raw.id === "string", raw, "id");
  object(raw.members);
  check(raw.members.owner, raw, "owner");
  const draft = createEmptyDraft();
  draft.slots = [];
  draft.reserved = [...new Set([...bundle.reserved, ...messages.keys()])];
  draft.otherIds = bundle.entries.filter(entry => entry !== record).map(entry => entry.id);
  draft.fixedId = String(raw.id ?? "");
  if (!draft.fixedId) repairs.push(problem(raw, t(locale, "generateId")));
  draft.category = String(raw.category ?? "");
  draft.weight = raw.weight === undefined ? DEFAULT_WEIGHT : numeric(raw, "weight");
  draft.globalEntries = list(raw.globalEntries, raw).map(node => condition(node, "globalEntries"));
  const slots = new Map();
  for (const id of ["owner", ...Object.keys(raw.members).filter(k => k !== "owner")]) {
    const member = raw.members[id];
    check(!member?.[tag], member, id);
    object(member, ["required", "skipChance", "entries", "intentions", "preEntries"]);
    check(member.required === undefined || typeof member.required === "boolean", member, "required");
    const slot = blankSlot(id);
    draft.slots.push(slot);
    slots.set(id, slot);
    slot.required = member.required ?? (id === "owner" ? true : null);
    if (member.skipChance !== undefined) {
      const skip = numeric(member, "skipChance");
      if (readNumber(skipRatio, skip) === null) {
        slot.invalidSkip = String(skip);
        slot.skipFromYaml = true;
      }
      else slot.skipChance = skip;
    }
    slot.entries = list(member.entries, member).map(node => condition(node, "entries"));
    const variants = list(member.intentions, member);
    check(variants.length, member, "intentions");
    for (const node of variants) {
      object(node, [...TEXT_FIELDS, "primary", "hiddenTime", "weight"]);
      check(node[tag] === "Intention", node, "!type:Intention");
      const item = createIntention(draft);
      check(node.primary === undefined || typeof node.primary === "boolean", node, "primary");
      restoreMissingKeys(draft, item, node);
      if ((node.primary ?? true) !== (id === "owner"))
        repairs.push(problem(node, `${id} → primary: ${id === "owner"}`));
      item.explicitWeight = node.weight !== undefined;
      if (item.explicitWeight) {
        const weight = numeric(node, "weight");
        if (validWeight(weight)) item.weight = weight;
        else item.invalidWeight = String(weight);
      }
      check(node.hiddenTime === undefined || typeof node.hiddenTime === "string" || typeof node.hiddenTime === "number", node, "hiddenTime");
      item.hiddenTime = typeof node.hiddenTime === "number" ? String(numeric(node, "hiddenTime")) : node.hiddenTime ?? "";
      for (const field of TEXT_FIELDS) {
        if (node[field] === undefined) continue;
        check(typeof node[field] === "string" && /^[a-zA-Z][\w-]*$/.test(node[field]), node, field);
        item.keys[field] = node[field];
        item.text[field] = messages.get(node[field]) ?? null;
      }
      slot.intentions.push(item);
    }
    slot.active = slot.intentions[0].uid;
  }
  for (const [source, member] of Object.entries(raw.members)) {
    const pre = member.preEntries;
    if (pre === undefined) continue;
    let groups;
    if (Array.isArray(pre)) {
      groups = pre.map(rule => [rule?.slot, [rule]]);
      repairs.push(problem(member, `preEntries → ${groups.map(([target]) => source + " → " + target).join(", ")}`));
    } else {
      object(pre);
      groups = Object.entries(pre);
    }
    for (const [target, rules] of groups) {
      check(slots.has(target), member, `${source}.preEntries.${target}`);
      for (const rule of list(rules, member)) {
        slots.get(target).preEntries.push({ ...condition(rule, "preEntries"), source });
      }
    }
  }
  draft.title = record.title || draft.slots[0].intentions[0].text.name?.split("\n")[0] || draft.fixedId;
  return { draft, repairs };
}
