import { allVariants } from "./draft.js";

export const COOLDOWN = 3000;
const cache = new Map();

async function translateName(title, signal) {
  // 100 Unicode characters fit within MyMemory's 500-byte query limit.
  const text = Array.from(title).slice(0, 100).join("");
  if (!/[а-яё]/i.test(text)) return text;
  if (cache.has(text)) return cache.get(text);
  const params = new URLSearchParams({ q: text, langpair: "ru|en", de: "intentioneditor@gmail.com" });
  const request = new AbortController();
  const cancel = () => request.abort();
  const timeout = setTimeout(cancel, 10000);
  signal.addEventListener("abort", cancel, { once: true });
  try {
    const response = await fetch("https://api.mymemory.translated.net/get?" + params, {
      signal: request.signal, credentials: "omit", referrerPolicy: "no-referrer"
    });
    if (response.status === 429) throw Error("quota");
    if (!response.ok) throw Error("unavailable");
    const result = await response.json();
    const value = result.responseData?.translatedText;
    if (result.quotaFinished === true || Number(result.responseStatus) === 429 ||
        /^(MYMEMORY WARNING|YOU USED ALL AVAILABLE)/i.test(value)) throw Error("quota");
    if (Number(result.responseStatus) !== 200 || typeof value !== "string" ||
        !/[a-z]/i.test(value) || /[а-яё]/i.test(value)) throw Error("unavailable");
    const translated = value.trim().replace(/&(?:#39|apos|#x27);/gi, "'").replace(/&(?:amp|quot);/gi, " ");
    cache.set(text, translated);
    return translated;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", cancel);
  }
}

// Never modify a draft while requests are in flight. Apply the whole batch in one undo step.
export async function translateTitles(draft, signal, progress = () => {}) {
  const names = new Set([draft.title.trim(), ...allVariants(draft).map(item => item.text.name?.trim())]);
  if ([...names].some(name => !name)) throw Error("missing");
  const result = new Map();
  for (const name of names) {
    signal.throwIfAborted();
    progress(result.size + 1, names.size);
    result.set(name, await translateName(name, signal));
  }
  signal.throwIfAborted();
  return result;
}
