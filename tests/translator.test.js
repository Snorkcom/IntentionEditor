import test from "node:test";
import assert from "node:assert/strict";
import { sample } from "./helpers.js";
import { translateTitles } from "../js/translator.js";
import { applyTranslations, scenarioId } from "../js/draft.js";
import { buildExportArtifacts } from "../js/exporters.js";

const success = translatedText => Response.json({ responseStatus: 200, responseData: { translatedText } });

test("MyMemory sees only distinct Russian titles, keeps English and caches results", async t => {
  const draft = sample(3);
  const items = draft.slots.map(slot => slot.intentions[0]);
  items[0].text.name = items[1].text.name = "Старый долг";
  items[2].text.name = "New job";
  const urls = [];
  t.mock.method(globalThis, "fetch", async url => {
    urls.push(new URL(url));
    return success(urls.length === 1 ? "Captain&#39;s debt" : "Old debt");
  });
  const signal = new AbortController().signal;
  const translations = await translateTitles(draft, signal);
  assert.deepEqual(await translateTitles(draft, signal), translations);
  assert.equal(urls.length, 2);
  assert.deepEqual(urls.map(url => url.searchParams.get("q")), [draft.title, "Старый долг"]);
  for (const url of urls) {
    assert.equal(url.origin + url.pathname, "https://api.mymemory.translated.net/get");
    assert.equal(url.searchParams.get("langpair"), "ru|en");
    assert.equal(url.searchParams.get("de"), "intentioneditor@gmail.com");
  }
  applyTranslations(draft, translations);
  assert.equal(scenarioId(draft), "CaptainsDebt");
  assert.equal(items[2].keys.name, "intentions-CaptainsDebt-new-job-name");
  assert.match(buildExportArtifacts(draft).ftl.content, /old-debt-2-name = Старый долг/);
});

test("quota, failed requests and invalid translations leave the whole draft intact", async t => {
  const draft = sample();
  draft.title = "Другой сценарий";
  draft.slots[0].intentions[0].text.name = "Глава";
  const original = structuredClone(draft);
  let reply;
  t.mock.method(globalThis, "fetch", async url => new URL(url).searchParams.get("q") === draft.title
    ? success("Another scenario") : reply());
  for (const [response, error] of [
    [() => new Response(null, { status: 429 }), /quota/],
    [() => Response.json({ quotaFinished: true }), /quota/],
    [() => Response.json({ responseStatus: "429" }), /quota/],
    [() => new Response(null, { status: 500 }), /unavailable/],
    [() => success("Глава"), /unavailable/],
    [() => success(""), /unavailable/],
    [() => { throw Error("offline"); }, /offline/]
  ]) {
    reply = response;
    await assert.rejects(translateTitles(draft, new AbortController().signal), error);
    assert.deepEqual(draft, original);
  }
});

test("missing names never start a request, long input is limited and cancellation stops the batch", async t => {
  const draft = sample();
  const controller = new AbortController();
  const mock = t.mock.method(globalThis, "fetch", async (url, {signal}) => {
    assert.equal(new URL(url).searchParams.get("q"), "Я".repeat(100));
    controller.abort();
    signal.throwIfAborted();
  });
  draft.title = "Я".repeat(500);
  const item = draft.slots[0].intentions[0];
  item.text.name = null;
  await assert.rejects(translateTitles(draft, controller.signal), /missing/);
  assert.equal(mock.mock.callCount(), 0);
  item.text.name = "Дальше";
  await assert.rejects(translateTitles(draft, controller.signal), { name: "AbortError" });
  assert.equal(mock.mock.callCount(), 1);
});
