import { DEFAULT_WEIGHT, SUFFIXES, TEXT_FIELDS, REQUIRED_TEXT, standardOocLocale } from "./constants.js";
import { GLOBAL_FIELDS, MEMBER_FIELDS } from "./catalogs.js";
import { appendVariant } from "./probabilities.js";

const russian = "абвгдеёжзийклмнопрстуфхцчшщъыьэюя";
const latin = ["a","b","v","g","d","e","yo","zh","z","i","y","k","l","m","n","o","p","r","s","t","u","f","kh","ts","ch","sh","shch","","y","","e","yu","ya"];
const base32 = "abcdefghijklmnopqrstuvwxyz234567";

export function randomCode(size = 12) {
  return Array.from(crypto.getRandomValues(new Uint8Array(size)), n => base32[n & 31]).join("");
}

function latinWords(title) {
  const clean = title.replace(/([a-zа-яё])([A-ZА-ЯЁ])/g, "$1 $2")
    .toLowerCase().replace(/[а-яё]/g, c => latin[russian.indexOf(c)]);
  return clean.split(/[^a-z0-9]+/).filter(Boolean);
}

export function scenarioPrefix(title) {
  const prefix = latinWords(title).map(s => s[0].toUpperCase() + s.slice(1)).join("");
  return (/^[A-Z]/.test(prefix) ? prefix : "Scenario" + prefix).slice(0, 24);
}

export function scenarioId(draft) {
  return draft.fixedId || scenarioPrefix(draft.title) + draft.suffix;
}

export function freezeId(draft) {
  draft.fixedId = scenarioId(draft);
}

export function newScenarioId(draft) {
  draft.suffix = randomCode(8).toUpperCase();
  draft.fixedId = "";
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

function allocateKeys(used, id, generate) {
  let keys;
  do {
    keys = keysForStem(`${id}-${generate()}`);
  } while (Object.values(keys).some(k => used.has(k)));
  return keys;
}

export function createKeys(draft, generate = randomCode) {
  const used = new Set([...draft.reserved, ...allVariants(draft).flatMap(i => Object.values(i.keys))]);
  return allocateKeys(used, scenarioId(draft), generate);
}

export function titleStem(name) {
  return latinWords(name ?? "").join("-") || "variant";
}

function titleGenerator(name) {
  const base = titleStem(name);
  let n = 0;
  return () => ++n === 1 ? base : base + "-" + n;
}

export function detachKey(draft, item, field, mode) {
  const generate = mode === "title" ? titleGenerator(item.text.name) : randomCode;
  item.keys[field] = createKeys(draft, generate)[field];
}

// Only new, unpublished intentions participate in automatic key generation.
export function syncFtlKeys(draft, mode) {
  const items = allVariants(draft);
  const id = scenarioId(draft);
  const used = new Set(draft.reserved);
  for (const item of items) {
    if (!item.autoCode) Object.values(item.keys).forEach(key => used.add(key));
  }
  for (const item of items) {
    if (!item.autoCode) continue;
    if (mode === "title") {
      item.keys = allocateKeys(used, id, titleGenerator(item.text.name));
    } else {
      item.keys = keysForStem(`${id}-${item.autoCode}`);
      if (Object.values(item.keys).some(key => used.has(key))) {
        item.keys = allocateKeys(used, id, randomCode);
        item.autoCode = generatedCode(item.keys);
      }
    }
    Object.values(item.keys).forEach(key => used.add(key));
  }
}

// Explicit regeneration also covers imported and previously exported key groups.
export function regenerateFtlKeys(draft, mode) {
  const items = allVariants(draft);
  const id = scenarioId(draft);
  const used = new Set(draft.reserved);
  const renamed = new Map();
  const previous = items.map(item => ({ ...item.keys }));
  for (const item of items) {
    if (item.autoCode) continue;
    // Remember which reserved keys belong to this intention across mode changes.
    item.originalKeys ??= Object.values(item.keys).filter(key => used.has(key));
    if (mode === "title") {
      for (const key of item.originalKeys) used.delete(key);
      for (const key of Object.values(item.keys)) used.delete(key);
    } else {
      for (const key of Object.values(item.keys)) used.add(key);
    }
  }
  for (const item of items) {
    if (item.autoCode) {
      if (mode === "random") item.autoCode = randomCode();
      continue;
    }
    const generate = mode === "title" ? titleGenerator(item.text.name) : randomCode;
    const keys = allocateKeys(used, id, generate);
    for (const field of TEXT_FIELDS) {
      used.add(keys[field]);
      const old = item.keys[field];
      if (field === "infoOOC" && standardOocLocale(item.text[field]) && isDefaultKey(old)) continue;
      // One shared FTL message must remain one message after the rename.
      if (!renamed.has(old)) renamed.set(old, keys[field]);
      const next = renamed.get(old);
      if (next === old) continue;
      if (item.text[field] === null) {
        item.pending ??= {};
        item.pending[field] ??= old;
      }
      item.keys[field] = next;
    }
  }
  syncFtlKeys(draft, mode);
  return items.some((item, index) => TEXT_FIELDS.some(field => item.keys[field] !== previous[index][field]));
}

export function freezeExport(draft, history = []) {
  freezeId(draft);
  const published = new Map();
  for (const item of allVariants(draft)) {
    if (!item.autoCode) continue;
    item.autoCode = null;
    published.set(item.uid, item.keys);
  }
  // Keep the published names reserved even after deleting a tab or undoing its creation.
  const keys = [...published.values()].flatMap(group => Object.values(group));
  draft.reserved = [...new Set([...draft.reserved, ...keys])];
  for (const snapshot of history) {
    if (snapshot.suffix !== draft.suffix) continue;
    snapshot.fixedId = draft.fixedId;
    snapshot.reserved = [...new Set([...snapshot.reserved, ...keys])];
    for (const item of allVariants(snapshot)) {
      if (!published.has(item.uid)) continue;
      item.keys = { ...published.get(item.uid) };
      item.autoCode = null;
    }
  }
}

function generatedCode(keys) {
  return /(?:^|-)([a-z2-7]{12})$/.exec(stemFromName(keys))?.[1];
}

// Recover the code from our exported fields, including when optional texts were omitted.
export function restoreMissingKeys(draft, item, imported) {
  item.autoCode = null;
  const stem = stemFromName(imported);
  if (!stem || imported.description !== keysForStem(stem).description) return;
  const id = scenarioId(draft);
  const code = stem.startsWith(id + "-") ? stem.slice(id.length + 1) : stem;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(code)) return;
  const keys = keysForStem(`${id}-${code}`);
  const used = new Set([...draft.reserved, ...allVariants(draft).flatMap(i => Object.values(i.keys))]);
  for (const field of TEXT_FIELDS) {
    if (imported[field] === undefined && !used.has(keys[field])) item.keys[field] = keys[field];
  }
}

export function createIntention(draft) {
  const keys = createKeys(draft);
  return {
    uid: randomCode(), keys, autoCode: generatedCode(keys),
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
    uid: randomCode(), id, required: true, skipChance: "",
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
    title: "", suffix: randomCode(8).toUpperCase(), fixedId: "",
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
    // Older drafts had no marker. Recognize only intact, unexported random key groups.
    for (const item of slot.intentions) {
      if (item.autoCode !== undefined || raw.fixedId || raw.reserved.length) continue;
      const code = generatedCode(item.keys);
      const stem = stemFromName(item.keys);
      if (code && Object.entries(keysForStem(stem)).every(([f, key]) => item.keys[f] === key))
        item.autoCode = code;
    }
  }
  return raw;
}

export function createCondition(scope, field) {
  const fields = scope === "globalEntries" ? GLOBAL_FIELDS : MEMBER_FIELDS;
  field ??= Object.keys(fields)[0];
  const meta = fields[field];
  const key = meta.type === "list" ? [] : meta.type === "map" ? [{job: "", count: ""}] : "";
  return { uid: randomCode(), field, operator: meta.ops[0], required: true, key, source: "" };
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

function separateOoc(draft, item, value, mode) {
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
  else detachKey(draft, item, "infoOOC", mode);
}

// A reused key designates one FTL message. Independent copies get fresh keys.
export function setText(draft, item, field, value, mode = "title") {
  // Imported defaults may share a physical key. Editing one must not edit its peers.
  if (field === "infoOOC" && !item.autoCode && value !== item.text[field])
    separateOoc(draft, item, value, mode);
  for (const variant of allVariants(draft)) {
    for (const f of TEXT_FIELDS) {
      if (variant.keys[f] === item.keys[field]) {
        variant.text[f] = value;
        if (variant.pending) delete variant.pending[f];
      }
    }
  }
}
