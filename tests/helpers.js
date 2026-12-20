import { createEmptyDraft, addSlot, syncFtlKeys } from "../js/draft.js";
import { readScenarios, parseFtl, importScenario } from "../js/importers.js";
import { buildExportArtifacts } from "../js/exporters.js";

export function sample(members = 1) {
  const draft = createEmptyDraft();
  draft.title = "Долг капитана";
  while (draft.slots.length < members) addSlot(draft);
  for (const slot of draft.slots) {
    Object.assign(slot.intentions[0].text, { name: slot.id, description: "Текст для " + slot.id });
  }
  syncFtlKeys(draft, "random");
  return draft;
}

export function read(text, ftl = "") {
  return importScenario(readScenarios([{ name: "test.yml", text }]), 0, parseFtl(ftl));
}

export function roundTrip(draft) {
  const out = buildExportArtifacts(draft);
  return read(out.scenario.content, out.ftl.content).draft;
}
