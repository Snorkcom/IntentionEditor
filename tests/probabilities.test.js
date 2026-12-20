import test from "node:test";
import assert from "node:assert/strict";
import { addIntention, addSlot } from "../js/draft.js";
import { percentages, setPercentage, removeVariant, exportWeights } from "../js/probabilities.js";
import { sample } from "./helpers.js";

test("preserves ratios on insert, editing and delete", () => {
  const draft = sample();
  const owner = draft.slots[0], items = owner.intentions;
  addIntention(draft, owner);
  assert.deepEqual(percentages(items), [50,50]);
  assert.deepEqual(exportWeights(items), [1,1]);
  assert.ok(setPercentage(items,0,60));
  addIntention(draft, owner);
  assert.deepEqual(percentages(items), [40,26.67,33.33]);
  assert.deepEqual(exportWeights(items), [6,4,5]);
  removeVariant(items,2);
  assert.deepEqual(exportWeights(items), [3,2]);
  assert.ok(setPercentage(items,1,"25,00"));
  assert.deepEqual(exportWeights(items), [3,1]);
  removeVariant(items,0);
  removeVariant(items,0);
  assert.deepEqual(percentages(items), [100]);
});

test("largest remainders affect display only, even after repeated edits", () => {
  const draft = sample();
  const owner = draft.slots[0], items = owner.intentions;
  addIntention(draft,owner);
  addIntention(draft,owner);
  assert.deepEqual(percentages(items), [33.34,33.33,33.33]);
  assert.deepEqual(exportWeights(items), [1,1,1]);
  for (let n=1; n<=120; n++) {
    setPercentage(items,n%3, String(n*57/100));
    assert.equal(percentages(items).reduce((a,b) => a + Math.round(b * 100),0),10000);
    assert.ok(exportWeights(items).every(w => Number.isInteger(w) && w > 0));
  }
});

test("invalid inputs do not change relative weights", () => {
  const items = [{weight:2}, {weight:3}];
  for (const invalid of ["","0","100","101","2.555","-4","NaN","x"]) {
    assert.equal(setPercentage(items,0,invalid),false);
  }
  assert.deepEqual(exportWeights(items),[2,3]);
});

test("new tabs inherit only three texts with independent keys and correct author precedence", () => {
  const draft = sample();
  const slot = draft.slots[0], first = slot.intentions[0];
  Object.assign(first.text,{author:"Owner",infoOOC:"Optional",infoMaterials:"Letter"});
  const second = addIntention(draft,slot,first);
  assert.deepEqual(second.text, {name:"",description:"",author:"Owner",infoOOC:"Optional",infoMaterials:"Letter"});
  assert.notEqual(second.keys.author, first.keys.author);
  second.text.author = "Second";
  second.text.infoMaterials = "Journal";
  assert.equal(first.text.infoMaterials,"Letter");
  const third = addIntention(draft,slot,second);
  assert.equal(third.text.author,"Second");
  assert.equal(third.text.infoMaterials,"Journal");
  third.text.author = "";
  assert.equal(addIntention(draft,slot,third).text.author,"Owner");
  assert.equal(addSlot(draft).intentions[0].text.author,"Owner");
  first.text.author = "";
  assert.equal(addSlot(draft).intentions[0].text.author,"Second");
});
