import test from "node:test";
import assert from "node:assert/strict";
import { sample } from "./helpers.js";
import { validateDraft } from "../js/validation.js";
import { createCondition, renameSlot, referencesTo } from "../js/draft.js";
import { buildOrder, cycleFor } from "../js/graph.js";
import { dictionaryOptions, TOKENS } from "../js/catalogs.js";
import { STRINGS } from "../js/data/ui-strings.js";
import { STORAGE_KEY } from "../js/constants.js";

function link(source, target) {
  const rule = createCondition("preEntries","AgeField");
  rule.source = source.id;
  target.preEntries.push(rule);
  return rule;
}

test("stable topological order covers parallel conditions and separate cycles", () => {
  const draft = sample(4);
  const [a,b,c,d] = draft.slots;
  link(a,c);
  link(c,b);
  link(c,b);
  assert.deepEqual(buildOrder(draft.slots),["owner","participant2","participant1","participant3"]);
  assert.deepEqual(cycleFor(draft.slots,a.id,b.id),[a.id,c.id,b.id,a.id]);
  assert.ok(validateDraft(draft).canYaml);
  link(b,a);
  link(d,d);
  const validation = validateDraft(draft);
  assert.deepEqual(validation.slotBuildOrder,[]);
  assert.equal(validation.errors.filter(i=>i.code === "cycle").length,5);
  assert.ok(validation.errors.some(i=>i.message.includes("owner → participant2 → participant1 → owner")));
});

test("direct cycle and missing references block export, optional sources warn", () => {
  const draft = sample(3);
  const [a,b,c] = draft.slots;
  b.required = false;
  link(b,c);
  assert.equal(validateDraft(draft).warnings[0].code,"optionalRef");
  link(c,b);
  assert.equal(validateDraft(draft).errors[0].code,"cycle");
  draft.slots = [a,b];
  assert.equal(validateDraft(draft).errors[0].code,"badSource");
});

test("reciprocal text references do not affect selection, renaming is exact", () => {
  const draft = sample(3);
  const [a,b,c] = draft.slots;
  const text = a.intentions[0].text;
  text.description = Object.keys(TOKENS).map(f=>"{ participant1-"+f+" }").join(" ") + " participant1 { participant2-sex }";
  b.intentions[0].text.description = "{ owner-name }";
  link(b,c);
  assert.ok(validateDraft(draft).canYaml);
  assert.equal(referencesTo(draft,b).length,2);
  renameSlot(draft,b,"targetHead");
  assert.equal(c.preEntries[0].source,"targetHead");
  assert.equal(text.description.match(/targetHead-/g).length,6);
  assert.match(text.description,/ participant1 \{ participant2-sex \}/);
  text.description += " { targetHead-mindId } { missing-job }";
  assert.equal(validateDraft(draft).errors.filter(i=>i.code==="badToken").length,2);
});

test("unknown dictionary IDs are preserved and do not block export", () => {
  const draft = sample();
  const rule = createCondition("entries","JobField");
  rule.key = ["Captain","CustomJob"];
  draft.slots[0].entries.push(rule);
  const result = validateDraft(draft);
  assert.ok(result.canFtl);
  assert.equal(result.warnings[0].code,"unknownId");
  assert.deepEqual(rule.key,["Captain","CustomJob"]);
  rule.operator = "GreaterThan";
  assert.equal(validateDraft(draft).errors[0].code,"badOperator");
});

test("invalid inputs block export and identify the correct target control", () => {
  const draft = sample(2);
  const slot = draft.slots[1], item = slot.intentions[0];
  slot.skipChance = 0.1;
  item.hiddenTime = "0m";
  item.weight = -1;
  draft.weight = 0;
  const result = validateDraft(draft);
  assert.deepEqual(result.errors.map(i=>i.code),["badWeight","badSkip","badChance","badTime"]);
  assert.equal(result.errors.at(-1).target,item.uid+"-hiddenTime");
  assert.equal(result.errors.at(-1).slot,slot.uid);
});

test("interface translations use matching placeholders and consistent probability labels", () => {
  const params = text => (text.match(/\{\w+\}/g) ?? []).sort();
  for (const [key, ru] of Object.entries(STRINGS.ru)) {
    assert.deepEqual(params(ru), params(STRINGS.en[key]), key);
  }
  for (const messages of Object.values(STRINGS)) {
    assert.equal(messages.chance, messages.tabChance);
  }
});

test("localized dictionaries search both languages and sort independently of game weight", () => {
  assert.equal(dictionaryOptions("jobs","en","Капитан")[0].id,"Captain");
  assert.equal(dictionaryOptions("jobs","ru","HeadOfPersonnel")[0].labels.ru,"Глава персонала");
  const weighted = dictionaryOptions("jobs","en");
  assert.ok(weighted.every((item,i)=>!i || item.displayWeight<=weighted[i-1].displayWeight));
  assert.notDeepEqual(weighted,dictionaryOptions("jobs","en","",false));
  assert.ok(Object.values(STRINGS).every(lang=>Object.values(lang).every(Boolean)));
  assert.equal(STORAGE_KEY,"intention-editor.draft.v3");
});
