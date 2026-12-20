import test from "node:test";
import assert from "node:assert/strict";
import { sample, read, roundTrip } from "./helpers.js";
import { GLOBAL_FIELDS, MEMBER_FIELDS } from "../js/catalogs.js";
import {
  ageUnit, canEdit, chanceInput, conditionInput, decimalText, formatDuration, inputs,
  integer, readNumber, skipText, skipValue, validInput
} from "../js/input-rules.js";
import { addIntention, createCondition, normalizeDraft } from "../js/draft.js";
import { buildExportArtifacts } from "../js/exporters.js";
import { setPercentage, percentages } from "../js/probabilities.js";
import { validateDraft } from "../js/validation.js";
import { exportView } from "../js/view.js";

test("numeric masks distinguish partial edits from complete finite values", () => {
  for (const meta of [GLOBAL_FIELDS.CrewCount, GLOBAL_FIELDS.AntagCount, GLOBAL_FIELDS.ExlusiveAntagCount,
    GLOBAL_FIELDS.Crew, MEMBER_FIELDS.AgeField]) {
    const profile = conditionInput(meta);
    assert.ok(profile.example && profile.hint);
    assert.ok(canEdit(profile, ""));
    assert.equal(readNumber(profile, ""), null);
    assert.equal(readNumber(profile, "0"), 0);
    assert.equal(readNumber(profile, "2147483647"), 2147483647);
    for (const bad of ["3abc", "-5", "1e5", "+5", "2.5", "2,5", "2147483648", " ", "NaN", ".inf"]) {
      assert.equal(canEdit(profile, bad), false, bad);
      assert.equal(readNumber(profile, bad), null, bad);
    }
  }
  assert.equal(readNumber({ ...integer, min: 2 }, 1), null);
  for (const value of ["", "12,", "0", "."]) {
    assert.ok(canEdit(inputs.weight, value));
    assert.equal(validInput(inputs.weight, value), false);
  }
  assert.equal(readNumber(inputs.weight, "2,5"), 2.5);
  assert.equal(readNumber(inputs.weight, ".5"), 0.5);
  assert.equal(decimalText(1e-7), "0.0000001");
  for (const value of ["1e3", "12,.3", "-1", "+5", "9".repeat(400)])
    assert.equal(canEdit(inputs.weight, value), false);
  assert.equal(readNumber(inputs.chance, "33,33"), readNumber(inputs.chance, "33.33"));
  assert.equal(canEdit(inputs.chance, "33.333"), false);
  assert.ok(validInput(inputs.skipChance, "0"));
  assert.ok(validInput(inputs.skipChance, "100"));
  assert.ok(!canEdit(inputs.skipChance, "101"));
  assert.equal(skipValue(""), "");
  assert.equal(skipValue("12,"), null);
  assert.equal(skipValue("100"), 1);
  assert.equal(skipValue("0,29"), 0.0029);
  assert.equal(skipText(0.0029), "0.29");
  assert.equal(skipText(1e-10), "0.00000001");
  assert.ok(!validInput(chanceInput(1), "33.33"));
  assert.ok(validInput(chanceInput(1), "100"));
  assert.ok(!canEdit(chanceInput(2), "100"));
  assert.ok(!validInput(inputs.chance, "0"));
  for (const name of ["5head", "Ю", "slot id", "_a", "-a"]) assert.ok(!canEdit(inputs.slotId, name));
  assert.ok(validInput(inputs.slotId, "target_1-A"));
});

test("time masks, localized notes and age units", () => {
  const station = conditionInput(GLOBAL_FIELDS.StationTime);
  for (const partial of ["", "1", "1h30", "1,"]) {
    assert.ok(canEdit(station, partial));
    assert.ok(!validInput(station, partial));
  }
  for (const value of ["30abc", "1m-5s", "-2h", "1.2.3m"]) assert.ok(!canEdit(station, value));
  assert.ok(validInput(inputs.hiddenTime, ""));
  assert.ok(!validInput(inputs.hiddenTime, "0m"));
  assert.ok(validInput(station, "0m"));
  assert.equal(formatDuration("1.5h", "ru"), "1 ч 30 мин");
  assert.equal(formatDuration("1,5h", "en"), "1 h 30 min");
  assert.equal(formatDuration("1h30m", "ru"), "1 ч 30 мин");
  assert.equal(formatDuration("1d15m30s500ms", "en"), "1 d 15 min 30 s 500 ms");
  assert.deepEqual([1,2,5,11,21,22,111].map(n => ageUnit(n, "ru")), ["год","года","лет","лет","год","года","лет"]);
  assert.equal(ageUnit(1, "en"), "year");
  assert.equal(ageUnit(35, "en"), "years");
});

function blocked(draft, target) {
  const result = validateDraft(draft);
  assert.equal(result.canYaml, false);
  assert.equal(result.canFtl, false);
  assert.ok(result.errors.some(issue => issue.target === target), target);
  const artifacts = buildExportArtifacts(draft);
  assert.equal(artifacts.scenario.content, null);
  assert.ok(artifacts.ftl.content.includes("owner"));
  assert.match(exportView(artifacts, result, "ru"), /восстановить предпросмотр YAML/);
  assert.match(exportView(artifacts, result, "en"), /restore the YAML preview/);
}

test("direct export protects numeric fields even when validation was not called", () => {
  const draft = sample(2);
  const slot = draft.slots[1];
  slot.required = false;
  const count = createCondition("globalEntries", "ExlusiveAntagCount");
  const crew = createCondition("globalEntries", "Crew");
  crew.key = [{ job: "Captain", count: 5 }];
  draft.globalEntries.push(count, crew);
  const age = createCondition("entries", "AgeField");
  age.key = 25;
  slot.entries.push(age);
  for (const value of ["3dsaassda", "", "1.5", -1, null, NaN, Infinity, -Infinity, 2147483648]) {
    count.key = value;
    assert.equal(buildExportArtifacts(draft).scenario.content, null);
    blocked(draft, count.uid + "-key");
  }
  count.key = 0;
  crew.key[0].count = "2asdsadsa";
  blocked(draft, crew.uid + "-count0");
  crew.key[0].count = "0";
  age.key = "5abc";
  blocked(draft, age.uid + "-key");
  age.key = 25;
  for (const value of [Infinity, NaN, -1, "2abc", null]) {
    draft.weight = value;
    blocked(draft, "scenario-weight");
    draft.weight = "2,5";
    slot.skipChance = value;
    blocked(draft, slot.uid + "-skipChance");
    slot.skipChance = 0;
    slot.intentions[0].weight = value;
    blocked(draft, slot.intentions[0].uid + "-chance");
    slot.intentions[0].weight = 10;
  }
  slot.intentions[0].hiddenTime = "1,5h";
  const out = buildExportArtifacts(draft).scenario.content;
  assert.match(out, /key: 0/);
  assert.match(out, /JobCaptain: 0/);
  assert.match(out, /weight: 2\.5/);
  assert.match(out, /skipChance: 0/);
  assert.match(out, /hiddenTime: 1\.5h/);
});

test("invalid imported numbers survive storage, identify exact fields and can be repaired", () => {
  const source = sample(2);
  source.slots[1].required = false;
  source.slots[1].skipChance = 0.25;
  const item = source.slots[0].intentions[0];
  item.explicitWeight = true;
  item.weight = 7;
  const rule = createCondition("globalEntries", "Crew");
  rule.key = [{ job:"Captain", count:4 }, { job:"Doctor", count:3 }];
  source.globalEntries.push(rule);
  const files = buildExportArtifacts(source);
  const yaml = files.scenario.content.replace("weight: 10", "weight: .inf")
    .replace("weight: 7", "weight: -.inf").replace("JobCaptain: 4", "JobCaptain: 2abc")
    .replace("JobDoctor: 3", "JobDoctor: .nan").replace("skipChance: 0.25", "skipChance: -1");
  const copy = normalizeDraft(JSON.parse(JSON.stringify(read(yaml, files.ftl.content).draft)));
  const slot = copy.slots[1], rows = copy.globalEntries[0], owner = copy.slots[0];
  const result = validateDraft(copy);
  assert.deepEqual(result.errors.map(i => i.target), [
    "scenario-weight", rows.uid + "-count0", rows.uid + "-count1",
    owner.intentions[0].uid + "-chance", slot.uid + "-skipChance"
  ]);
  assert.match(result.errors[3].message, /-\.inf/);
  assert.equal(copy.weight, ".inf");
  assert.equal(rows.key[0].count, "2abc");
  assert.equal(rows.key[1].count, ".nan");
  blocked(copy, "scenario-weight");
  copy.weight = 5;
  rows.key[0].count = 0;
  rows.key[1].count = 3;
  delete slot.invalidSkip;
  slot.skipChance = 0.5;
  assert.ok(!setPercentage(owner.intentions, 0, 10));
  assert.ok(setPercentage(owner.intentions, 0, 100));
  assert.ok(validateDraft(copy).canFtl);
  assert.ok(validateDraft(roundTrip(copy)).canFtl);
  assert.throws(() => read(yaml.replace("JobDoctor: .nan", "JobDoctor: [2]")));
  assert.ok(!validateDraft(read(files.scenario.content.replace("weight: 7", 'weight: "7"')).draft).canYaml);
});

test("invalid chance remains separate from the last valid distribution", () => {
  const draft = sample();
  const owner = draft.slots[0];
  Object.assign(addIntention(draft,owner).text,{name:"Second",description:"Other"});
  const items = owner.intentions;
  items[1].invalidChance = "12,";
  assert.deepEqual(percentages(items), [50,50]);
  blocked(draft, items[1].uid + "-chance");
  assert.ok(setPercentage(items,1,"33,33"));
  assert.deepEqual(percentages(items), [66.67,33.33]);
  assert.ok(validateDraft(draft).canYaml);
  assert.ok(buildExportArtifacts(draft).scenario.content);
});
