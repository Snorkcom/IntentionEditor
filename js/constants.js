export const APP_TITLE = "IntentionEditor";
export const APP_VERSION = "2.0.0";
export const STORAGE_KEY = "intention-editor.draft.v3";
export const LOCALE_STORAGE_KEY = "intention-editor.locale.v1";
export const THEME_STORAGE_KEY = "intention-editor.theme.v1";
export const KEY_MODE_STORAGE_KEY = "intention-editor.ftl-key-mode.v1";

export const SUFFIXES = {
  name: "name", description: "description", author: "author",
  infoOOC: "ooc-info", infoMaterials: "copy"
};
export const TEXT_FIELDS = Object.keys(SUFFIXES);
export const REQUIRED_TEXT = ["name", "description"];
export const DEFAULT_WEIGHT = 10;
export const DEFAULT_OOC = {
  ru: "Намерение – это лишь предложение для отыгрыша. Вы можете следовать ему полностью, частично или вовсе отказаться от него. Другие игроки не обязаны вам подыгрывать. Уважайте их решения и соблюдайте правила сервера.",
  en: "An intention is just a roleplay suggestion. You can follow it in full, follow it in part, or ignore it entirely. Other players are not obliged to play along. Respect their decisions and follow the server rules."
};

export function standardOocLocale(text) {
  return Object.keys(DEFAULT_OOC).find(locale => DEFAULT_OOC[locale] === text);
}
