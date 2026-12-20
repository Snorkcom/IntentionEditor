import { button, field, option } from "./view.js";
import { escapeHtml as esc } from "./utils.js";
import { dictionaryOptions, TOKENS } from "./catalogs.js";
import { readScenarios, parseFtl, importScenario, attachFtl } from "./importers.js";
import { validateDraft } from "./validation.js";
import { t } from "./i18n.js";
import { allVariants, scenarioId, titleStem } from "./draft.js";

function modal(locale, title, body, wide = false) {
  const box = document.createElement("dialog");
  box.className = wide ? "wide" : "";
  box.innerHTML = `<div class="modal-header"><h2>${esc(title)}</h2>
    <button class="dismiss" aria-label="${t(locale,"close")}">×</button></div>${body}`;
  document.body.append(box);
  box.querySelector(".dismiss").onclick = () => box.close();
  box.addEventListener("close", () => box.remove(), { once: true });
  box.showModal();
  return box;
}

export function openSettings(state, update, regenerate) {
  const tr = key => t(state.locale, key);
  const box = modal(state.locale, tr("settings"), '<div class="settings-body"></div>');
  const body = box.querySelector(".settings-body");
  function toggle(label, action, choices) {
    return `<div class="setting-row"><strong>${label}</strong>
      <div class="locale-switch" role="group" aria-label="${label}">${choices.map(([id, name]) =>
        button(action, name, `data-value="${id}" aria-pressed="${id === state[action]}"`,
          id === state[action] ? "is-active" : "")).join("")}</div></div>`;
  }
  function mode(value, code) {
    return `<label class="key-choice">
      <input type="radio" name="keyMode" value="${value}" ${state.keyMode === value ? "checked" : ""}>
      <span><strong>${tr(value + "Keys")}</strong><small>${tr(value + "KeysHint")}</small>
        <code>intentions-${esc(scenarioId(state.draft))}-<strong>${code}</strong>-name = ${tr("keyExample")}</code></span>
    </label>`;
  }
  function draw() {
    box.setAttribute("aria-label", tr("settings"));
    box.querySelector("h2").textContent = tr("settings");
    box.querySelector(".dismiss").setAttribute("aria-label", tr("close"));
    body.innerHTML = `${toggle(tr("uiLanguage"), "locale", [["ru", "RU"], ["en", "EN"]])}
      ${toggle(tr("theme"), "theme", [["light", tr("light")], ["dark", tr("dark")]])}
      <fieldset class="key-options">
        <legend>${tr("keyMode")}</legend>
        <small>${tr("keyStructure")}</small>
        ${mode("title", titleStem(tr("keyExample")))}
        ${mode("random", "7m4k2p6tx3qw")}
        <small>${tr("keyModeHint")}</small>
      </fieldset>
      <div class="dialog-actions">
        ${button("regenerate-keys", tr("regenerateKeys"))}
        ${button("done", tr("done"), "", "button-prominent")}
      </div>`;
  }
  body.onclick = event => {
    const control = event.target.closest("button");
    if (!control) return;
    const { action, value } = control.dataset;
    if (action === "done") return box.close();
    if (action === "regenerate-keys") {
      const mode = tr(state.keyMode + "Keys");
      let message = t(state.locale, "regenerateConfirm", { mode });
      if (state.keyMode === "title" && allVariants(state.draft).some(item => item.text.name === null))
        message += " " + tr("missingNamesHint");
      return confirmChange(state.locale, message, "regenerate", () => {
        box.close();
        regenerate();
      });
    }
    if (state[action] === value) return;
    update(action, value);
    draw();
    body.querySelector(`[data-action="${action}"][aria-pressed="true"]`).focus({ preventScroll: true });
  };
  body.onchange = event => update("keyMode", event.target.value);
  draw();
  return box;
}

export function confirmChange(locale, message, action, callback, affected = []) {
  const box = modal(locale, t(locale, "confirm"), `<p>${esc(message)}</p>
    ${affected.length ? `<p>${t(locale,"affected")}</p><ul>${affected.map(s => `<li>${esc(s)}</li>`).join("")}</ul>` : ""}
    <div class="dialog-actions">${button("cancel",t(locale,"cancel"),"autofocus")}
    ${button("accept",t(locale,action),"",action === "delete" ? "danger" : "button-prominent")}</div>`);
  box.querySelector('[data-action="cancel"]').onclick = () => box.close();
  box.querySelector('[data-action="accept"]').onclick = () => {
    box.close();
    callback();
  };
}

export function pickToken(state, insert) {
  const { locale, draft } = state;
  const box = modal(locale, t(locale, "insert"), `<div class="field-grid two">
    ${field("who", t(locale,"slot"), `<select id="who">${draft.slots.map(slot => option(slot.id, slot.id)).join("")}</select>`)}
    ${field("what", t(locale,"property"), `<select id="what">${Object.entries(TOKENS).map(([k,v])=>option(k,v[locale])).join("")}</select>`)}
    </div><div class="dialog-actions">${button("insert",t(locale,"insertHere"),"", "button-prominent")}</div>`);
  box.querySelector('[data-action="insert"]').onclick = () => {
    const value = `{ ${box.querySelector("#who").value}-${box.querySelector("#what").value} }`;
    box.close();
    insert(value);
  };
}

export function pickValue(state, dict, apply) {
  const { locale } = state;
  const tr = (key, p) => t(locale, key, p);
  const box = modal(locale, tr("choose"), `<div class="lookup">
    <input autofocus type="search" aria-label="${tr("search")}" placeholder="${tr("search")}">
    <select aria-label="${tr("sort")}">${option("priority",tr("priority"), state.sort)}${option("alphabet",tr("alphabet"), state.sort)}</select>
    </div><div class="searchable-options"></div>`);
  const search = box.querySelector("input");
  const list = box.querySelector(".searchable-options");
  function refresh() {
    const query = search.value.trim();
    const entries = dictionaryOptions(dict, locale, query, state.sort !== "alphabet");
    list.innerHTML = entries.map(({id, labels}) => `<button class="searchable-option" data-id="${esc(id)}">
      <strong>${esc(labels[locale] ?? id)}</strong><span>${esc(id)}</span></button>`).join("");
    if (query && !entries.some(entry => entry.id === query)) {
      list.insertAdjacentHTML("beforeend", button("custom",tr("custom",{id:query}),`data-id="${esc(query)}"`,"searchable-option"));
    }
    list.scrollTop = 0;
  }
  search.oninput = refresh;
  search.onkeydown = event => {
    if (event.key === "Enter") list.querySelector("[data-id]")?.click();
    if (event.key === "ArrowDown") list.querySelector("[data-id]")?.focus();
  };
  box.querySelector("select").onchange = e => { state.sort = e.target.value; refresh(); };
  list.onclick = e => {
    const control = e.target.closest("[data-id]");
    if (!control) return;
    box.close();
    apply(control.dataset.id);
  };
  refresh();
}

export function openImport(state, accept) {
  const { locale } = state;
  const tr = (key, p) => t(locale, key, p);
  function source(kind, extensions) {
    return `<label class="field"><strong>${kind}</strong>
      <input type="file" id="files-${kind}" accept="${extensions}" multiple>
      <textarea id="paste-${kind}" rows="5" spellcheck="false" placeholder="${tr("paste")}"></textarea></label>`;
  }
  const box = modal(locale, tr("importTitle"), `<p>${tr("importHelp")}</p>
    <div id="sources"><div class="field-grid two">${source("YAML",".yaml,.yml")}${source("FTL",".ftl")}</div>
    <div class="dialog-actions">${button("preview",tr("preview"),"","button-prominent")}</div></div>
    <div id="selection" hidden>
      <div id="choose-record"><strong></strong><p class="warning"></p>
        <select aria-label="${tr("selectRecord")}"></select></div>
      <div id="summary"></div>
      <div class="dialog-actions">${button("back",tr("back"))}${button("open",tr("open"),"","button-prominent")}</div>
    </div>
    <p role="alert" class="error"></p>`, true);
  const get = selector => box.querySelector(selector);
  const action = key => get(`[data-action="${key}"]`);
  const choose = get("#choose-record select");
  let bundle, messages, candidate, count;
  async function files(kind) {
    const items = await Promise.all([...get("#files-" + kind).files].map(async file =>
      ({ name: file.name, text: await file.text() })));
    const pasted = get("#paste-" + kind).value;
    if (pasted.trim()) items.push({ name: kind, text: pasted });
    return items;
  }
  function showPreview() {
    candidate = null;
    get(".error").textContent = "";
    get("#summary").innerHTML = "";
    action("open").disabled = true;
    try {
      let repairs = [];
      if (bundle) {
        const result = importScenario(bundle, Number(choose.value), messages, locale);
        candidate = result.draft;
        repairs = result.repairs;
      } else {
        candidate = structuredClone(state.draft);
        count = attachFtl(candidate, messages, true);
        if (!count) throw Error(tr("noMatches"));
      }
      const validation = validateDraft(candidate, locale);
      get("#summary").innerHTML = `<h3>${esc(candidate.title)}</h3>
        <p>${tr("participants")} · ${candidate.slots.length} &nbsp; ${tr("intentions")} · ${candidate.slots.reduce((n,s)=>n+s.intentions.length,0)}</p>
        ${repairs.length ? `<strong>${tr("repairs")}</strong><ul>${repairs.map(r => `<li>${esc(r)}</li>`).join("")}</ul>` : ""}
        <div class="issues-list">${validation.issues.map(i =>
          `<div class="issue issue-${i.severity}">${esc(i.path)} · ${esc(i.message)}</div>`).join("")}</div>`;
      action("open").disabled = false;
    } catch (error) {
      get(".error").textContent = error.message;
    }
  }
  action("preview").onclick = async () => {
    get(".error").textContent = "";
    try {
      const yamlFiles = await files("YAML");
      const ftlFiles = await files("FTL");
      if (!yamlFiles.length && !ftlFiles.length) throw Error(tr("emptyImport"));
      messages = parseFtl(ftlFiles.map(f => f.text).join("\n\n"), locale);
      bundle = yamlFiles.length ? readScenarios(yamlFiles, locale) : null;
      get("#choose-record").hidden = !bundle;
      if (bundle) {
        get("#choose-record strong").textContent = tr("found",{n:bundle.entries.length});
        get("#choose-record p").textContent = bundle.duplicates.length ? tr("duplicates")+" · "+bundle.duplicates.join(", ") : "";
        choose.innerHTML = bundle.entries.map((entry,i) => option(i, `${entry.duplicate ? "⚠ " : ""}${entry.id} · ${entry.name} #${entry.line}`)).join("");
      }
      action("open").textContent = tr(bundle ? "open" : "attach");
      get("#sources").hidden = true;
      get("#selection").hidden = false;
      showPreview();
    } catch (error) {
      get(".error").textContent = error.message;
    }
  };
  choose.onchange = showPreview;
  action("back").onclick = () => {
    get("#selection").hidden = true;
    get("#sources").hidden = false;
    get(".error").textContent = "";
  };
  action("open").onclick = () => confirmChange(locale, tr(bundle ? "replaceDraft" : "replaceTexts"), "replace", () => {
    box.close();
    accept(candidate, bundle ? tr("loaded") : tr("attached",{n:count}));
  });
}
