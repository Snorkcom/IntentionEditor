import { DEFAULT_WEIGHT, SUFFIXES, TEXT_FIELDS, REQUIRED_TEXT, standardOocLocale } from "./constants.js";
import { GLOBAL_FIELDS, MEMBER_FIELDS } from "./catalogs.js";
import { appendVariant } from "./probabilities.js";

const russian = "абвгдеёжзийклмнопрстуфхцчшщъыьэюя";
const latin = ["a","b","v","g","d","e","yo","zh","z","i","y","k","l","m","n","o","p","r","s","t","u","f","kh","ts","ch","sh","shch","","y","","e","yu","ya"];
// Local UI handles only. These values never appear in YAML or FTL.
export function newUid() {
  return Array.from(crypto.getRandomValues(new Uint8Array(10)), byte => byte.toString(16).padStart(2, "0")).join("");
}

const MAX_STEM = 100;

function latinWords(title) {
  const clean = title.replace(/['’]/g, "").replace(/([a-zа-яё])([A-ZА-ЯЁ])/g, "$1 $2")
    .toLowerCase().replace(/[а-яё]/g, c => latin[russian.indexOf(c)]);
  return clean.split(/[^a-z0-9]+/).filter(Boolean);
}

export function scenarioPrefix(title) {
  const prefix = latinWords(title).map(s => s[0].toUpperCase() + s.slice(1)).join("");
  return (/^[A-Z]/.test(prefix) ? prefix : "Scenario" + prefix).slice(0, MAX_STEM);
}

function availableId(draft, title) {
  const base = scenarioPrefix(title);
  let id = base;
  for (let n = 2; draft.otherIds.includes(id); n++) {
    id = base.slice(0, MAX_STEM - String(n).length) + n;
  }
  return id;
}

export function scenarioId(draft) {
  return draft.fixedId || availableId(draft, draft.title);
}

export function newScenarioId(draft) {
  draft.fixedId = availableId(draft, draft.title);
}

export function allVariants(draft) {
  return draft.slots.flatMap(slot => slot.intentions);
}

export function usesField(item, field) {
  return REQUIRED_TEXT.includes(field) || item.text[field] === null || !!item.text[field]?.trim();
}

function keysForStem(stem) {
  return Object.fromEntries(TEXT_FIELDS.map(f => [f, `intentions-${stem}-${SUFFIXES[f]}`]));
}

function stemFromName(keys) {
  return /^intentions-([\w-]+)-name$/.exec(keys.name)?.[1];
}

export function titleStem(name) {
  return latinWords(name ?? "").join("-") || "variant";
}

function allocateKeys(used, id, name) {
  const prefix = id.slice(0, MAX_STEM);
  const title = titleStem(name);
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? "" : "-" + n;
    const part = title.slice(0, MAX_STEM - suffix.length).replace(/-+$/, "");
    const keys = keysForStem(`${prefix}-${part}${suffix}`);
    if (!Object.values(keys).some(key => used.has(key))) return keys;
  }
}

function occupied(draft) {
  return new Set([...draft.reserved, ...allVariants(draft).flatMap(i => Object.values(i.keys))]);
}

export function detachKey(draft, item, field) {
  const used = occupied(draft);
  item.keys[field] = allocateKeys(used, scenarioId(draft), item.translatedName ?? item.text.name)[field];
}

// Imported keys stay untouched until the user explicitly edits that title or translates.
export function syncFtlKeys(draft) {
  const items = allVariants(draft);
  const id = scenarioId(draft);
  const used = new Set(draft.reserved);
  const changed = new Set(items.filter(item => !item.locked || (item.translatedName && item.generatedFor !== id)));
  for (const item of changed) {
    for (const key of item.originalKeys ?? []) used.delete(key);
  }
  for (const item of items) {
    if (!changed.has(item)) Object.values(item.keys).forEach(key => used.add(key));
  }
  const renamed = new Map();
  for (const item of changed) {
    const keys = allocateKeys(used, id, item.translatedName ?? item.text.name);
    for (const field of TEXT_FIELDS) {
      used.add(keys[field]);
      const old = item.keys[field];
      // Common imported messages keep one definition, including after a translation.
      if (item.locked) {
        if (!renamed.has(old)) renamed.set(old, keys[field]);
        keys[field] = renamed.get(old);
      }
      if (item.text[field] === null && old !== keys[field]) {
        item.pending ??= {};
        item.pending[field] ??= old;
      }
    }
    item.keys = keys;
    item.generatedFor = id;
  }
}

export function unlockTitle(draft, item) {
  if (!item) {
    draft.fixedId = "";
    return;
  }
  item.locked = false;
  delete item.translatedName;
}

export function applyTranslations(draft, translations) {
  const translated = title => translations.get(title.trim()) ?? title.trim();
  draft.fixedId = availableId(draft, translated(draft.title));
  for (const item of allVariants(draft)) {
    item.locked = true;
    item.translatedName = translated(item.text.name);
    item.generatedFor = null;
  }
  syncFtlKeys(draft);
}

export function restoreMissingKeys(draft, item, imported) {
  item.locked = true;
  item.originalKeys = TEXT_FIELDS.map(field => imported[field]).filter(Boolean);
  const stem = stemFromName(imported);
  if (!stem || imported.description !== keysForStem(stem).description) return;
  const keys = keysForStem(stem);
  const used = occupied(draft);
  for (const field of TEXT_FIELDS) {
    if (imported[field] === undefined && !used.has(keys[field])) item.keys[field] = keys[field];
  }
}

export function createIntention(draft) {
  const keys = allocateKeys(occupied(draft), scenarioId(draft), "");
  return {
    uid: newUid(), keys, locked: false,
    text: Object.fromEntries(TEXT_FIELDS.map(f => [f, ""])),
    weight: DEFAULT_WEIGHT, explicitWeight: false, hiddenTime: ""
  };
}

export function addIntention(draft, slot, source) {
  const item = createIntention(draft);
  const variants = allVariants(draft);
  const author = [source, draft.slots[0]?.intentions[0], ...variants].find(i =>
    i && (i.text.author === null || i.text.author.trim()));
  for (const field of ["author", "infoOOC", "infoMaterials"]) {
    const original = field === "author" ? author : source;
    if (!original) continue;
    item.text[field] = original.text[field];
    if (item.text[field] === null) {
      // YAML may be opened before its translations. Resolve this copy when FTL arrives.
      item.pending ??= {};
      item.pending[field] = original.pending?.[field] ?? original.keys[field];
    }
  }
  appendVariant(slot.intentions, item);
  slot.active = item.uid;
  return item;
}

export function blankSlot(id) {
  return {
    uid: newUid(), id, required: true, skipChance: "",
    entries: [], preEntries: [], intentions: [], active: ""
  };
}

export function addSlot(draft) {
  let n = 1;
  while (draft.slots.some(s => s.id === "participant" + n)) n++;
  const slot = blankSlot(draft.slots.length ? "participant" + n : "owner");
  draft.slots.push(slot);
  addIntention(draft, slot);
  return slot;
}

export function createEmptyDraft() {
  const draft = {
    title: "", fixedId: "",
    weight: DEFAULT_WEIGHT, category: "Neutral", globalEntries: [],
    slots: [], reserved: [], otherIds: []
  };
  addSlot(draft);
  return draft;
}

export function normalizeDraft(raw) {
  if (!raw?.slots?.length || raw.slots[0].id !== "owner") return createEmptyDraft();
  for (const slot of raw.slots) {
    if (!slot.intentions.some(i => i.uid === slot.active)) slot.active = slot.intentions[0]?.uid;
    for (const item of slot.intentions) {
      // Preserve older imported or previously published key groups.
      item.locked ??= item.autoCode === null || (!item.autoCode && !!raw.fixedId);
      if (item.locked && !item.translatedName)
        item.originalKeys ??= Object.values(item.keys).filter(key => raw.reserved.includes(key));
      delete item.autoCode;
    }
  }
  delete raw.suffix;
  syncFtlKeys(raw);
  return raw;
}

export function createCondition(scope, field) {
  const fields = scope === "globalEntries" ? GLOBAL_FIELDS : MEMBER_FIELDS;
  field ??= Object.keys(fields)[0];
  const meta = fields[field];
  const key = meta.type === "list" ? [] : meta.type === "map" ? [{job: "", count: ""}] : "";
  return { uid: newUid(), field, operator: meta.ops[0], required: true, key, source: "" };
}

export function textReferences(text) {
  return Array.from((text ?? "").matchAll(/\{([^{}]*)\}/g), match => {
    const value = match[1].trim();
    const sep = value.lastIndexOf("-");
    return { slot: sep > 0 ? value.slice(0, sep) : "", field: value.slice(sep + 1), value };
  });
}

export function referencesTo(draft, slot) {
  const refs = [];
  for (const other of draft.slots) {
    if (other === slot) continue;
    for (const condition of other.preEntries) {
      if (condition.source === slot.id) refs.push(`${other.id} · ${condition.field}`);
    }
    for (const item of other.intentions) {
      for (const field of TEXT_FIELDS) {
        if (textReferences(item.text[field]).some(ref => ref.slot === slot.id))
          refs.push(`${other.id} · ${item.text.name || item.keys.name} · ${field}`);
      }
    }
  }
  return refs;
}

export function renameSlot(draft, slot, name) {
  if (slot === draft.slots[0] || name === slot.id) return;
  if (slot.id && draft.slots.filter(s => s.id === slot.id).length === 1) {
    for (const other of draft.slots) {
      for (const condition of other.preEntries) {
        if (condition.source === slot.id) condition.source = name;
      }
    }
    for (const item of allVariants(draft)) {
      for (const f of TEXT_FIELDS) {
        if (item.text[f]) item.text[f] = item.text[f].replace(/\{\s*([^{}\s]+)-([a-z]+)\s*\}/g,
          (whole, id, prop) => id === slot.id ? `{ ${name}-${prop} }` : whole);
      }
    }
  }
  slot.id = name;
}

const isDefaultKey = key => /-ooc-info-(ru|en)(-\d+)?$/.test(key);

function separateOoc(draft, item, value) {
  const current = item.keys.infoOOC;
  if (!isDefaultKey(current)) {
    if (!standardOocLocale(item.text.infoOOC) && !standardOocLocale(value)) return;
    const shared = allVariants(draft).some(i => TEXT_FIELDS.some(f =>
      (i !== item || f !== "infoOOC") && i.keys[f] === current));
    if (!shared) return;
  }
  const stem = stemFromName(item.keys);
  const key = stem && keysForStem(stem).infoOOC;
  if (key && !draft.reserved.includes(key) && !allVariants(draft).some(i => Object.values(i.keys).includes(key)))
    item.keys.infoOOC = key;
  else detachKey(draft, item, "infoOOC");
}

// A reused key designates one FTL message. Independent copies get fresh keys.
export function setText(draft, item, field, value) {
  // Imported defaults may share a physical key. Editing one must not edit its peers.
  if (field === "infoOOC" && item.locked && value !== item.text[field])
    separateOoc(draft, item, value);
  for (const variant of allVariants(draft)) {
    for (const f of TEXT_FIELDS) {
      if (variant.keys[f] === item.keys[field]) {
        variant.text[f] = value;
        if (variant.pending) delete variant.pending[f];
      }
    }
  }
}
