import test from "node:test";
import assert from "node:assert/strict";
import { sample, read, roundTrip } from "./helpers.js";
import { buildExportArtifacts } from "../js/exporters.js";
import {
  addIntention, createCondition, createKeys, detachKey, freezeExport, freezeId,
  normalizeDraft, regenerateFtlKeys, scenarioId, scenarioPrefix, syncFtlKeys, titleStem
} from "../js/draft.js";
import { attachFtl, parseFtl } from "../js/importers.js";
import { setPercentage } from "../js/probabilities.js";
import { DEFAULT_OOC } from "../js/constants.js";
import { setText } from "../js/draft.js";

test("standard OOC has one definition per scenario and language, with independent edits after import", () => {
  const draft = sample(2);
  const owner = draft.slots[0];
  owner.intentions[0].text.infoOOC = DEFAULT_OOC.ru;
  const copy = addIntention(draft, owner, owner.intentions[0]);
  Object.assign(copy.text, { name: "Other", description: "Description" });
  draft.slots[1].intentions[0].text.infoOOC = DEFAULT_OOC.ru;
  const base = `intentions-${scenarioId(draft)}-ooc-info-`;
  for (const mode of ["title", "random"]) {
    syncFtlKeys(draft, mode);
    const out = buildExportArtifacts(draft);
    assert.equal(out.scenario.content.split("infoOOC: " + base + "ru\n").length - 1, 3);
    assert.equal(out.ftl.content.split(DEFAULT_OOC.ru).length - 1, 1);
    const restored = roundTrip(draft);
    assert.deepEqual(buildExportArtifacts(restored), out);
    const [first, second] = restored.slots[0].intentions;
    setText(restored, first, "infoOOC", "Custom");
    assert.equal(second.text.infoOOC, DEFAULT_OOC.ru);
    setText(restored, second, "infoOOC", DEFAULT_OOC.en);
    regenerateFtlKeys(restored, mode);
    const edited = buildExportArtifacts(restored);
    assert.ok(edited.ftl.content.includes(base + "ru = " + DEFAULT_OOC.ru));
    assert.ok(edited.ftl.content.includes(base + "en = " + DEFAULT_OOC.en));
    assert.ok(edited.ftl.content.includes(" = Custom\n"));
    assert.deepEqual(buildExportArtifacts(roundTrip(restored)), edited);
  }
});

test("stable scenario ID, transliteration, title comment and only two artifacts", () => {
  const draft = sample();
  assert.match(scenarioId(draft),/^DolgKapitana[A-Z2-7]{8}$/);
  assert.equal(scenarioPrefix("Лучший глава"),"LuchshiyGlava");
  assert.equal(scenarioPrefix("Secret Hero"),"SecretHero");
  assert.equal(scenarioPrefix("длинное название длинное название").length,24);
  draft.title = "Secret Hero";
  freezeId(draft);
  const old = scenarioId(draft);
  draft.title = "Новое название #4";
  const out = buildExportArtifacts(draft);
  assert.deepEqual(Object.keys(out),["scenario","ftl"]);
  assert.equal(out.scenario.filename, "intention_scenarios." + old + ".yml");
  assert.equal(out.ftl.filename, "intentions." + old + ".ftl");
  assert.match(out.scenario.content,/^# scenario-title: Новое название #4\n- type: intentionScenario/);
  assert.ok(out.ftl.content.startsWith(`# ${old} / owner / 1\n`));
  assert.ok(out.scenario.content.includes(`name: intentions-${old}-`));
  assert.doesNotMatch(out.scenario.content, /CrewCount|textParameterBindings|intentionTemplate|uid:/);
  const imported = roundTrip(draft);
  assert.equal(imported.title,draft.title);
  assert.equal(scenarioId(imported),old);
});

test("scenario title in YAML and full scenario ID in both exports", () => {
  const draft = sample();
  draft.title = "Карачик";
  draft.suffix = "ZEVCEZNN";
  const item = draft.slots[0].intentions[0];
  Object.assign(item.text, { name: "Арбуз", description: "Описание Арбуза", author: "Салам" });
  syncFtlKeys(draft, "title");
  const {scenario, ftl} = buildExportArtifacts(draft);
  assert.ok(scenario.content.startsWith("# scenario-title: Карачик\n- type: intentionScenario\n  id: KarachikZEVCEZNN\n"));
  for (const field of ["name", "description", "author"]) {
    assert.ok(scenario.content.includes(`${field}: intentions-KarachikZEVCEZNN-arbuz-${field}\n`));
  }
  assert.equal(ftl.content, `# KarachikZEVCEZNN / owner / 1
intentions-KarachikZEVCEZNN-arbuz-name = Арбуз
intentions-KarachikZEVCEZNN-arbuz-description = Описание Арбуза
intentions-KarachikZEVCEZNN-arbuz-author = Салам
`);
  assert.deepEqual(buildExportArtifacts(roundTrip(draft)), {scenario, ftl});
  const legacy = scenario.content.replace("scenario-title:", "editor-title:").replaceAll("KarachikZEVCEZNN-arbuz", "arbuz");
  const imported = read(legacy).draft;
  assert.equal(imported.title, "Карачик");
  syncFtlKeys(imported, "title");
  assert.equal(imported.slots[0].intentions[0].keys.description, "intentions-arbuz-description");
  assert.ok(buildExportArtifacts(imported).scenario.content.startsWith("# scenario-title: Карачик\n"));
});

test("editing the scenario title updates only unpublished prefixes in both modes", () => {
  for (const mode of ["title", "random"]) {
    const draft = sample(2);
    syncFtlKeys(draft, mode);
    const [a, b] = draft.slots.map(slot => slot.intentions[0]);
    const old = scenarioId(draft);
    const initial = a.keys.name;
    draft.title = "Новый сценарий";
    const preview = buildExportArtifacts(draft);
    assert.equal(a.keys.name, initial);
    syncFtlKeys(draft, mode);
    assert.deepEqual(buildExportArtifacts(draft), preview);
    const id = scenarioId(draft);
    assert.notEqual(id, old);
    assert.equal(a.keys.name, initial.replace(old, id));
    freezeExport(draft);
    draft.title = "Ещё одно название";
    syncFtlKeys(draft, mode);
    const output = buildExportArtifacts(draft);
    assert.ok(output.ftl.content.includes(`# ${id} / participant1 / 1\n${b.keys.name} =`));
    assert.ok(output.scenario.content.includes(`name: ${initial.replace(old, id)}`));
  }
});

test("FTL codes survive renaming and reordering, reserved keys cause retry", () => {
  const draft = sample();
  const owner = draft.slots[0];
  const initial = owner.intentions[0].keys;
  const prefix = `intentions-${scenarioId(draft)}-`;
  assert.match(initial.name,new RegExp(`^${prefix}[a-z2-7]{12}-name$`));
  draft.reserved.push(prefix + "conflict-copy");
  const codes = ["conflict","unique"];
  assert.equal(createKeys(draft,()=>codes.shift()).name,prefix + "unique-name");
  const next = addIntention(draft,owner);
  next.text.name = "Next";
  next.text.description = "Another";
  owner.intentions.reverse();
  const imported = roundTrip(draft);
  assert.equal(imported.slots[0].intentions[1].keys.name,initial.name);
});

test("title keys use the intention name and keep YAML and FTL in sync", () => {
  const draft = sample();
  const item = draft.slots[0].intentions[0];
  const original = { ...item.keys };
  const id = scenarioId(draft);
  item.text.name = "Старый долг";
  syncFtlKeys(draft, "title");
  assert.equal(titleStem("  Ёж, Съёмка / SpaceStation 14  "), "yozh-syomka-space-station-14");
  assert.equal(titleStem("?!"), "variant");
  const base = `intentions-${id}-staryy-dolg`;
  assert.deepEqual(item.keys, {
    name: base + "-name", description: base + "-description",
    author: base + "-author", infoOOC: base + "-ooc-info", infoMaterials: base + "-copy"
  });
  const out = buildExportArtifacts(draft);
  assert.ok(out.scenario.content.includes(`name: ${base}-name`));
  assert.ok(out.ftl.content.includes(`${base}-name = Старый долг`));
  const imported = roundTrip(draft);
  syncFtlKeys(imported, "random");
  assert.deepEqual(imported.slots[0].intentions[0].keys, item.keys);
  assert.deepEqual(buildExportArtifacts(imported), out);
  item.text.name = "Новый долг";
  syncFtlKeys(draft, "title");
  assert.equal(item.keys.name, `intentions-${id}-novyy-dolg-name`);
  syncFtlKeys(draft, "random");
  assert.deepEqual(item.keys, original);
  assert.equal(scenarioId(draft), id);
});

test("transliteration reserves all suffixes across slots and locks exported keys in history", () => {
  const draft = sample(2);
  const [a, b] = draft.slots.map(slot => slot.intentions[0]);
  const previous = structuredClone(draft);
  const base = `intentions-${scenarioId(draft)}-kapitan`;
  draft.reserved.push(base + "-copy");
  a.text.name = "Капитан!";
  b.text.name = "Kapitan";
  syncFtlKeys(draft, "title");
  assert.equal(a.keys.name, base + "-2-name");
  assert.equal(b.keys.author, base + "-3-author");
  freezeExport(draft, [previous]);
  a.text.name = "Новое название";
  syncFtlKeys(draft, "random");
  syncFtlKeys(previous, "title");
  assert.equal(a.keys.name, base + "-2-name");
  assert.deepEqual(previous.slots[0].intentions[0].keys, a.keys);
  draft.slots.pop();
  const added = addIntention(draft, draft.slots[0], a);
  added.text.name = "капитан";
  syncFtlKeys(draft, "title");
  assert.equal(added.keys.description, base + "-4-description");
});

test("old drafts, attached messages and shared imported keys retain their identity", () => {
  const draft = sample(2);
  const [a, b] = draft.slots.map(slot => slot.intentions[0]);
  const prefix = `intentions-${scenarioId(draft)}-`;
  for (const field of Object.keys(a.keys)) a.keys[field] = a.keys[field].replace(prefix, "intentions-");
  delete a.autoCode;
  syncFtlKeys(normalizeDraft(draft), "title");
  assert.equal(a.keys.name, prefix + "owner-name");
  attachFtl(draft, new Map([[a.keys.name, "Импорт"]]), true);
  syncFtlKeys(draft, "random");
  assert.equal(a.keys.name, prefix + "owner-name");
  a.keys.author = b.keys.author = "common-author";
  a.text.author = b.text.author = "Flaska";
  const imported = roundTrip(draft);
  syncFtlKeys(imported, "title");
  const [first, second] = imported.slots.map(slot => slot.intentions[0]);
  assert.equal(first.keys.author, "common-author");
  assert.equal(second.keys.author, "common-author");
  detachKey(imported, first, "author", "title");
  assert.equal(first.keys.author, prefix + "import-author");
  assert.equal(second.keys.author, "common-author");
});

test("regeneration updates both files and keeps shared imported messages linked", () => {
  const source = sample(2);
  for (const slot of source.slots) {
    const item = slot.intentions[0];
    item.text.name = "Арбуз";
    item.keys.author = "common-author";
    item.text.author = "Flaska";
  }
  const draft = roundTrip(source);
  const base = `intentions-${scenarioId(source)}-arbuz`;
  draft.reserved.push(base + "-copy");
  assert.equal(regenerateFtlKeys(draft, "title"), true);
  const [a, b] = draft.slots.map(slot => slot.intentions[0]);
  assert.equal(a.keys.name, base + "-2-name");
  assert.equal(b.keys.name, base + "-3-name");
  assert.equal(a.keys.author, base + "-2-author");
  assert.equal(b.keys.author, a.keys.author);
  const out = buildExportArtifacts(draft);
  assert.equal(out.scenario.content.split("author: " + a.keys.author).length - 1, 2);
  assert.equal(out.ftl.content.split(a.keys.author + " = Flaska").length - 1, 1);
  assert.equal(regenerateFtlKeys(draft, "title"), false);
  syncFtlKeys(draft, "random");
  assert.deepEqual(buildExportArtifacts(draft), out);
  assert.deepEqual(buildExportArtifacts(roundTrip(draft)), out);
});

test("random regeneration refreshes published and unpublished keys together", () => {
  const draft = sample();
  freezeExport(draft);
  const owner = draft.slots[0];
  const next = addIntention(draft, owner);
  Object.assign(next.text, { name: "Долг", description: "Описание" });
  const before = owner.intentions.map(item => item.keys.name);
  assert.equal(regenerateFtlKeys(draft, "random"), true);
  const after = owner.intentions.map(item => item.keys.name);
  assert.notEqual(after[0], after[1]);
  for (const key of after) {
    assert.ok(!before.includes(key));
    assert.match(key, /^intentions-DolgKapitana[A-Z2-7]{8}-[a-z2-7]{12}-name$/);
  }
  syncFtlKeys(draft, "random");
  assert.deepEqual(owner.intentions.map(item => item.keys.name), after);
  assert.deepEqual(buildExportArtifacts(roundTrip(draft)), buildExportArtifacts(draft));
});

test("regeneration before attaching FTL remembers the original YAML references", () => {
  const source = sample(2);
  source.slots[1].intentions[0].text.name = "Variant";
  syncFtlKeys(source, "title");
  const { scenario, ftl } = buildExportArtifacts(source);
  const draft = read(scenario.content).draft;
  regenerateFtlKeys(draft, "random");
  regenerateFtlKeys(draft, "title");
  assert.equal(attachFtl(draft, parseFtl(ftl.content), true), 4);
  assert.deepEqual(draft.slots.map(s => s.intentions[0].text), source.slots.map(s => s.intentions[0].text));
  regenerateFtlKeys(draft, "title");
  assert.deepEqual(buildExportArtifacts(draft), { scenario, ftl });
});

test("non-symmetric comparisons are grouped at the source without flipping operator", () => {
  const draft = sample(2);
  const other = draft.slots[1];
  for (const field of ["AgeField","JobField"]) {
    const rule = createCondition("preEntries",field);
    rule.source = "owner";
    if (field === "AgeField") rule.operator = "GreaterThan";
    other.preEntries.push(rule);
  }
  const out = buildExportArtifacts(draft).scenario.content;
  assert.match(out,/owner:[\s\S]*preEntries:\s+participant1:\s+- !type:AgeField\s+operator: GreaterThan\s+- !type:JobField/);
  const copy = roundTrip(draft);
  assert.deepEqual(copy.slots[1].preEntries.map(i=>i.source),["owner","owner"]);
  assert.equal(copy.slots[1].preEntries[0].operator,"GreaterThan");
  assert.equal(copy.slots[0].preEntries.length,0);
});

test("weight reduction, hidden time, optional flags and skip chance retain zero and false", () => {
  const draft = sample(2);
  const other = draft.slots[1];
  other.required = false;
  other.skipChance = 0;
  Object.assign(addIntention(draft,other).text,{name:"Other",description:"Try this."});
  other.intentions[1].hiddenTime = "1h20m";
  setPercentage(other.intentions,0,"60");
  const out = buildExportArtifacts(draft).scenario.content;
  assert.match(out,/required: false\s+skipChance: 0/);
  assert.match(out,/primary: false\s+weight: 3/);
  assert.match(out,/primary: false\s+weight: 2\s+hiddenTime: 1h20m/);
  for (const chance of [0,0.1,1]) {
    other.skipChance = chance;
    assert.equal(roundTrip(draft).slots[1].skipChance,chance);
  }
});

test("shared FTL keys appear once and preserve multiline values", () => {
  const draft = sample(2);
  const a = draft.slots[0].intentions[0], b = draft.slots[1].intentions[0];
  a.keys.author = b.keys.author = "intentions-shared-author";
  a.text.author = b.text.author = "User";
  a.text.description = "Первая строка\n\n{ participant1-name }\n    Indented";
  const ftl = buildExportArtifacts(draft).ftl.content;
  assert.equal(ftl.match(/^intentions-shared-author =/gm).length,1);
  assert.equal(roundTrip(draft).slots[0].intentions[0].text.description,a.text.description);
});
