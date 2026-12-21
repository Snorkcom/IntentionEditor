import test from "node:test";
import assert from "node:assert/strict";
import { sample, read, roundTrip } from "./helpers.js";
import { buildExportArtifacts } from "../js/exporters.js";
import {
  addIntention, createCondition, applyTranslations, detachKey, newScenarioId, unlockTitle,
  normalizeDraft, scenarioId, scenarioPrefix, syncFtlKeys, titleStem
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
  syncFtlKeys(draft);
  const out = buildExportArtifacts(draft);
  assert.equal(out.scenario.content.split("infoOOC: " + base + "ru\n").length - 1, 3);
  assert.equal(out.ftl.content.split(DEFAULT_OOC.ru).length - 1, 1);
  const restored = roundTrip(draft);
  assert.deepEqual(buildExportArtifacts(restored), out);
  const [first, second] = restored.slots[0].intentions;
  setText(restored, first, "infoOOC", "Custom");
  assert.equal(second.text.infoOOC, DEFAULT_OOC.ru);
  setText(restored, second, "infoOOC", DEFAULT_OOC.en);
  const edited = buildExportArtifacts(restored);
  assert.ok(edited.ftl.content.includes(base + "ru = " + DEFAULT_OOC.ru));
  assert.ok(edited.ftl.content.includes(base + "en = " + DEFAULT_OOC.en));
  assert.ok(edited.ftl.content.includes(" = Custom\n"));
  assert.deepEqual(buildExportArtifacts(roundTrip(restored)), edited);
});

test("imported custom key for the standard OOC text survives opening and exporting", () => {
  const draft = sample();
  draft.slots[0].intentions[0].text.infoOOC = DEFAULT_OOC.ru;
  const { scenario, ftl } = buildExportArtifacts(draft);
  const old = "intentions-DolgKapitana-ooc-info-ru";
  const yaml = scenario.content.replace(old, "custom-shared-ooc");
  const source = ftl.content.replace(old, "custom-shared-ooc");
  const imported = read(yaml, source).draft;
  assert.equal(buildExportArtifacts(imported).scenario.content, yaml);
  assert.equal(buildExportArtifacts(imported).ftl.content, source);
});

test("stable scenario ID, transliteration, title comment and only two artifacts", () => {
  const draft = sample();
  assert.equal(scenarioId(draft), "DolgKapitana");
  assert.equal(scenarioPrefix("Лучший глава"),"LuchshiyGlava");
  assert.equal(scenarioPrefix("Secret Hero"),"SecretHero");
  assert.ok(scenarioPrefix("длинное название длинное название").length > 24);
  buildExportArtifacts(draft);
  draft.title = "Новое название #4";
  const old = "NovoeNazvanie4";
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
  const item = draft.slots[0].intentions[0];
  Object.assign(item.text, { name: "Арбуз", description: "Описание Арбуза", author: "Салам" });
  syncFtlKeys(draft);
  const {scenario, ftl} = buildExportArtifacts(draft);
  assert.ok(scenario.content.startsWith("# scenario-title: Карачик\n- type: intentionScenario\n  id: Karachik\n"));
  for (const field of ["name", "description", "author"]) {
    assert.ok(scenario.content.includes(`${field}: intentions-Karachik-arbuz-${field}\n`));
  }
  assert.equal(ftl.content, `# Karachik / owner / 1
intentions-Karachik-arbuz-name = Арбуз
intentions-Karachik-arbuz-description = Описание Арбуза
intentions-Karachik-arbuz-author = Салам
`);
  assert.deepEqual(buildExportArtifacts(roundTrip(draft)), {scenario, ftl});
  const legacy = scenario.content.replace("scenario-title:", "editor-title:").replaceAll("Karachik-arbuz", "arbuz");
  const imported = read(legacy).draft;
  assert.equal(imported.title, "Карачик");
  syncFtlKeys(imported);
  assert.equal(imported.slots[0].intentions[0].keys.description, "intentions-arbuz-description");
  assert.ok(buildExportArtifacts(imported).scenario.content.startsWith("# scenario-title: Карачик\n"));
});

test("scenario and intention each get 100 characters, including duplicate numbers", () => {
  const draft = sample(3);
  assert.equal(titleStem("  Ёж, Съёмка / SpaceStation 14  "), "yozh-syomka-space-station-14");
  assert.equal(titleStem("?!"), "variant");
  draft.title = "Я".repeat(145);
  const items = draft.slots.map(slot => slot.intentions[0]);
  for (const item of items) {
    item.text.name = "Д".repeat(145);
    item.text.infoOOC = "Примечание";
  }
  syncFtlKeys(draft);
  assert.equal(scenarioId(draft).length, 100);
  assert.equal(new Set(items.map(item => item.keys.name)).size, 3);
  const prefix = "intentions-" + scenarioId(draft) + "-";
  assert.equal(items[0].keys.infoOOC, prefix + "d".repeat(100) + "-ooc-info");
  assert.equal(items[1].keys.infoOOC, prefix + "d".repeat(98) + "-2-ooc-info");
  assert.equal(items[2].keys.name, prefix + "d".repeat(98) + "-3-name");
  draft.otherIds.push(scenarioId(draft));
  assert.match(scenarioId(draft), /^.{99}2$/);
  assert.deepEqual(buildExportArtifacts(roundTrip(draft)), buildExportArtifacts(draft));
});

test("repeated names and collisions with optional fields get stable numeric suffixes", () => {
  const draft = sample(2);
  draft.otherIds = ["DolgKapitana", "DolgKapitana2"];
  draft.fixedId = "DolgKapitana";
  assert.equal(scenarioId(draft), "DolgKapitana");
  newScenarioId(draft);
  assert.equal(scenarioId(draft), "DolgKapitana3");
  const prefix = "intentions-DolgKapitana3-staryy-dolg";
  draft.reserved.push(prefix + "-copy");
  const [a,b] = draft.slots.map(slot => slot.intentions[0]);
  a.text.name = b.text.name = "Старый долг";
  syncFtlKeys(draft);
  assert.equal(a.keys.name, prefix + "-2-name");
  assert.equal(b.keys.name, prefix + "-3-name");
  const before = buildExportArtifacts(draft);
  assert.deepEqual(buildExportArtifacts(normalizeDraft(structuredClone(draft))), before);
});

test("old unpublished drafts migrate, imported or published names stay fixed", () => {
  const draft = sample(2);
  const [a,b] = draft.slots.map(slot => slot.intentions[0]);
  draft.suffix = "ZEVCEZNN";
  delete a.locked;
  delete b.locked;
  a.autoCode = "abc";
  a.keys.name = "old-abc";
  b.autoCode = null;
  b.keys.name = "from-import";
  normalizeDraft(draft);
  assert.equal(a.keys.name, "intentions-DolgKapitana-owner-name");
  assert.equal(b.keys.name, "from-import");
  attachFtl(draft, new Map([[a.keys.name, "Импорт"]]), true);
  syncFtlKeys(draft);
  assert.equal(a.keys.name, "intentions-DolgKapitana-owner-name");
  a.keys.author = b.keys.author = "common-author";
  a.text.author = b.text.author = "Flaska";
  const imported = roundTrip(draft);
  const [first, second] = imported.slots.map(slot => slot.intentions[0]);
  detachKey(imported, first, "author");
  assert.equal(first.keys.author, "intentions-DolgKapitana-import-author");
  assert.equal(second.keys.author, "common-author");
});

test("translation preserves shared imported messages, text and locks until explicit edit", () => {
  const draft = roundTrip(sample(2));
  for (const slot of draft.slots) {
    const item = slot.intentions[0];
    item.text.name = "Арбуз";
    item.keys.author = "common-author";
    item.text.author = "Flaska";
  }
  const translations = new Map([[draft.title, "Captain’s debt"], ["Арбуз", "Watermelon"]]);
  const base = "intentions-CaptainsDebt-watermelon";
  draft.reserved.push(base + "-copy");
  applyTranslations(draft, translations);
  const [a,b] = draft.slots.map(slot => slot.intentions[0]);
  assert.equal(a.keys.name, base + "-2-name");
  assert.equal(b.keys.name, base + "-3-name");
  assert.equal(a.keys.author, base + "-2-author");
  assert.equal(b.keys.author, a.keys.author);
  assert.ok(a.locked && b.locked);
  const out = buildExportArtifacts(draft);
  assert.equal(out.scenario.content.split("author: " + a.keys.author).length - 1, 2);
  assert.equal(out.ftl.content.split(a.keys.author + " = Flaska").length - 1, 1);
  assert.match(out.ftl.content, /-name = Арбуз/);
  applyTranslations(draft, translations);
  assert.deepEqual(buildExportArtifacts(draft), out);
  assert.deepEqual(buildExportArtifacts(roundTrip(draft)), out);
  unlockTitle(draft, a);
  a.text.name = "Green Apple";
  syncFtlKeys(draft);
  assert.equal(a.keys.name, "intentions-CaptainsDebt-green-apple-name");
  assert.equal(b.keys.name, base + "-3-name");
  unlockTitle(draft);
  draft.title = "Fruit Market";
  syncFtlKeys(draft);
  assert.equal(a.keys.name, "intentions-FruitMarket-green-apple-name");
  assert.equal(b.keys.name, "intentions-FruitMarket-watermelon-name");
});

test("explicit title change before attaching the FTL retains missing text references", () => {
  const out = buildExportArtifacts(sample());
  const draft = read(out.scenario.content).draft;
  const item = draft.slots[0].intentions[0];
  unlockTitle(draft, item);
  setText(draft, item, "name", "Manual title");
  syncFtlKeys(draft);
  attachFtl(draft, parseFtl(out.ftl.content));
  assert.equal(item.text.description, "Текст для owner");
  assert.equal(item.text.name, "Manual title");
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
  const draft = roundTrip(sample(2));
  const a = draft.slots[0].intentions[0], b = draft.slots[1].intentions[0];
  a.keys.author = b.keys.author = "intentions-shared-author";
  a.text.author = b.text.author = "User";
  a.text.description = "Первая строка\n\n{ participant1-name }\n    Indented";
  const ftl = buildExportArtifacts(draft).ftl.content;
  assert.equal(ftl.match(/^intentions-shared-author =/gm).length,1);
  assert.equal(roundTrip(draft).slots[0].intentions[0].text.description,a.text.description);
});
