import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { sample, roundTrip } from "./helpers.js";
import { addIntention, createCondition } from "../js/draft.js";
import { importScenario, readScenarios } from "../js/importers.js";
import { buildExportArtifacts } from "../js/exporters.js";
import { validateDraft } from "../js/validation.js";
import { editorView, errorHint, exportView } from "../js/view.js";

const draft = sample(2);
const [owner, other] = draft.slots;
other.preEntries.push({ ...createCondition("preEntries","DepartmentField"), source: "owner" });
Object.assign(addIntention(draft,owner).text,{name:"Alternative", description:"{ participant1-name }"});
const validation = validateDraft(draft);
assert.ok(validation.canFtl);
assert.deepEqual(buildExportArtifacts(roundTrip(draft)),buildExportArtifacts(draft));
for (const locale of ["ru","en"]) {
  const html = editorView({draft,locale,theme:"light",validation,collapsed:new Set()});
  const output = exportView(buildExportArtifacts(draft), validation, locale);
  assert.equal((output.match(/data-action="translate"/g) ?? []).length, locale === "ru" ? 1 : 0);
  assert.doesNotMatch(html, /data-action="translate"/);
  assert.match(html, /data-preview-id="scenario"/);
  assert.match(html, /data-action="settings" aria-haspopup="dialog"/);
  assert.ok(html.includes(locale === "ru" ? "Настройки" : "Settings"));
  assert.doesNotMatch(html, /data-action="(?:theme|locale)"/);
  assert.equal(html.match(/role="tablist"/g).length,2);
  assert.equal(html.match(/role="tab"/g).length,3);
  assert.deepEqual([...html.matchAll(/data-tab-hint="([^"]+)"/g)].map(m => m[1]),
    Array(3).fill(locale === "ru" ? "Вероятность выпадения" : "Selection probability"));
  assert.equal(html.match(/class="error-count" role="img" title="" hidden/g).length,5);
  for (const [, header] of html.matchAll(/<div class="slot-header">([\s\S]*?)<\/div>/g)) {
    assert.doesNotMatch(header, /class="count"/);
    assert.match(header, /class="error-count"/);
  }
  assert.deepEqual([...html.matchAll(/data-action="token" data-field="(\w+)"/g)].map(match => match[1]),
    ["description", "infoMaterials", "description", "infoMaterials"]);
  assert.ok(html.includes("50%") && html.includes("100%"));
  assert.ok(!html.includes("undefined"));

  const invalid = sample();
  const slot = invalid.slots[0];
  const first = slot.intentions[0];
  first.text.name = first.text.description = "";
  addIntention(invalid, slot);
  const errors = validateDraft(invalid,locale).errors;
  const hint = errorHint(locale,errors,"slot");
  const heading = locale === "ru" ? "Ошибки" : "Errors";
  assert.equal(hint.split("\n")[0], heading);
  assert.ok(hint.includes(errors[0].path));
  assert.ok(hint.endsWith(locale === "ru" ? "Ещё ошибок – 1" : "Additional errors – 1"));
  const tabHint = errorHint(locale,errors.filter(e => e.item === first.uid),"tab");
  assert.equal(tabHint.split("\n")[0], heading);
  assert.ok(tabHint.includes(errors[1].message));
  assert.equal(errorHint(locale,[],"tab"),"");
}
console.log("PASS independent slot tabs, RU/EN error hints and YAML + FTL round trip");

const dir = new URL("../docs-source/new-intentions-format/",import.meta.url);
if (existsSync(dir)) {
  const bundle = readScenarios(["new1.yml","new2.yml","new3.yml"].map(name => ({
    name, text: readFileSync(new URL(name,dir),"utf8")
  })));
  assert.equal(bundle.entries.length,53);
  assert.deepEqual(bundle.duplicates,["CrateBarReform","StationRomanceSupplier"]);
  let changes = 0;
  for (const [index,entry] of bundle.entries.entries()) {
    const { draft: candidate, repairs } = importScenario(bundle,index);
    changes += repairs.length;
    const checks = validateDraft(candidate);
    assert.deepEqual(checks.errors.map(i=>i.code),entry.duplicate ? ["duplicateId"] : [],entry.id);
    assert.equal(checks.canFtl,false);
    assert.equal(buildExportArtifacts(roundTrip(candidate)).scenario.content,buildExportArtifacts(candidate).scenario.content);
  }
  console.log("PASS 53 scenarios, 2 duplicate ID groups,",changes,"suggested repairs and 53 stable re-exports");
} else {
  console.log("Optional sample files unavailable, skipped the local content check.");
}
