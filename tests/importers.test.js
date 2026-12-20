import test from "node:test";
import assert from "node:assert/strict";
import { sample, read, roundTrip } from "./helpers.js";
import { readScenarios, parseFtl, importScenario, attachFtl } from "../js/importers.js";
import { buildExportArtifacts } from "../js/exporters.js";
import { validateDraft } from "../js/validation.js";
import { addIntention, createCondition } from "../js/draft.js";
import { GLOBAL_FIELDS, MEMBER_FIELDS } from "../js/catalogs.js";

const yaml = `- type: intentionScenario
  id: A
  category: Friendly
  members:
    owner:
      intentions:
      - !type:Intention
        name: shared-name
        description: shared-description
      entries:
      - !type:JobField
        operator: NotContains
        key: [Captain, Mime] # inline
`;

test("multiple records, duplicate ids, file locations and picking a single record", () => {
  const bundle = readScenarios([{name:"a.yml",text: yaml + yaml},{name:"b.yml",text: yaml.replace("id: A","id: B")}]);
  assert.equal(bundle.entries.length,3);
  assert.deepEqual(bundle.duplicates,["A"]);
  assert.equal(bundle.entries[1].line,yaml.split("\n").length);
  assert.equal(validateDraft(importScenario(bundle,0).draft).canYaml,false);
  const chosen = importScenario(bundle,2).draft;
  assert.equal(chosen.fixedId,"B");
  assert.equal((buildExportArtifacts(chosen).scenario.content.match(/- type: /g)??[]).length,1);
});

test("YAML without translations can be saved, FTL attached later by exact key", () => {
  const {draft} = read(yaml);
  const status = validateDraft(draft);
  assert.ok(status.canYaml && !status.canFtl);
  const messages = parseFtl("shared-name = Name\nshared-description = Details\nextra = unused");
  assert.equal(attachFtl(draft, messages),2);
  assert.ok(validateDraft(draft).canFtl);
  assert.doesNotMatch(buildExportArtifacts(draft).ftl.content,/unused/);
  assert.equal(read(yaml,"shared-name = Hello").draft.title,"Hello");
});

test("pending copies load their own texts even if YAML is opened before FTL", () => {
  const source = sample();
  const original = source.slots[0].intentions[0];
  original.text.author = "Author";
  original.text.infoMaterials = "Letter";
  const files = buildExportArtifacts(source);
  const {draft} = read(files.scenario.content);
  const slot = draft.slots[0];
  assert.deepEqual(slot.intentions[0].keys,original.keys);
  const added = addIntention(draft,slot,slot.intentions[0]);
  attachFtl(draft,parseFtl(files.ftl.content));
  assert.equal(added.text.author,"Author");
  assert.equal(added.text.infoMaterials,"Letter");
  assert.notEqual(added.keys.author,original.keys.author);
});

test("rejects legacy format, duplicate keys, aliases, unsupported tags and conflicting translations", () => {
  assert.throws(()=>read("- type: scenarioTemplate"),/intentionScenario/);
  assert.throws(()=>read(yaml.replace("id: A","id: A\n  id: A")),/test.yml/);
  assert.throws(()=>read(yaml.replace("key: [Captain, Mime]","key: *unknown")));
  assert.throws(()=>read(yaml.replace("JobField","UnknownField")),/UnknownField/);
  assert.throws(()=>read(yaml.replace("owner:","secondary:")),/owner/);
  assert.throws(()=>parseFtl("a = one\na = two"),/FTL/);
});

test("all field types keep their typed keys and required flags", () => {
  const draft = sample();
  const data = {
    int: 28, duration:"20m", map:[{job:"SecurityOfficer",count:2},{job:"SecurityCadet",count:1}],
    list:["Human"], id:"Female"
  };
  for (const [scope, definitions] of [["globalEntries",GLOBAL_FIELDS],["entries",MEMBER_FIELDS]]) {
    for (const [field,meta] of Object.entries(definitions)) {
      const rule = createCondition(scope,field);
      rule.key = field === "Gamemode" ? "Traitor" : data[meta.type];
      rule.required = false;
      (scope === "entries" ? draft.slots[0] : draft)[scope].push(rule);
    }
  }
  const result = roundTrip(draft);
  assert.deepEqual(result.globalEntries.map(i=>i.key),draft.globalEntries.map(i=>i.key));
  assert.deepEqual(result.slots[0].entries.map(i=>i.key),draft.slots[0].entries.map(i=>i.key));
  assert.ok(result.slots[0].entries.every(rule=>!rule.required));
  assert.equal(validateDraft(result).errors.length,0);
});

test("imported numeric weights stay unchanged until an edit", () => {
  const draft = sample();
  const slot = draft.slots[0];
  Object.assign(addIntention(draft,slot).text,{name:"Two",description:"Other text"});
  slot.intentions[0].weight = 7.5;
  slot.intentions[1].weight = 15;
  const copy = roundTrip(draft);
  assert.deepEqual(copy.slots[0].intentions.map(v=>v.weight),[7.5,15]);
  assert.deepEqual(buildExportArtifacts(copy),buildExportArtifacts(draft));
});

test("preview reports case, secondary primary and alternate preEntries corrections", () => {
  const {draft,repairs} = read(yaml.replace("NotContains","notContains") + `      preEntries:
      - !type:SpeciesField
        operator: NotEquals
        slot: donor
    donor:
      intentions:
      - !type:Intention
        name: another-name
        description: another-description
`);
  assert.equal(repairs.length,3);
  assert.equal(draft.slots[1].preEntries[0].source,"owner");
  assert.equal(draft.slots[0].entries[0].operator,"NotContains");
});
