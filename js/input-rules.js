// Shared by the form, validation, import and YAML export. An incomplete value
// may be edited, but must never be coerced to a number.
export const integer = { kind: "integer", mode: "numeric", min: 0, max: 2147483647 };
export const positiveDecimal = { kind: "positiveDecimal", mode: "decimal", positive: true };
const percentage = { kind: "percentage", mode: "decimal", min: 0, max: 100, unit: "%" };
const duration = { kind: "duration", mode: "text" };
const slotId = { kind: "slotId", mode: "text" };

export const inputs = {
  slotId: { ...slotId, example: "targetHead", hint: "slotHint" },
  weight: { ...positiveDecimal, example: 10, hint: "weightHint" },
  chance: { ...percentage, positive: true, places: 2, example: 33.33, hint: "chanceHint" },
  skipChance: { ...percentage, optional: true, example: 25, hint: "skipHint" },
  hiddenTime: { ...duration, optional: true, positive: true, hint: "timeHint" }
};

export function conditionInput(meta) {
  return { ...(meta.type === "duration" ? duration : integer), ...meta.input };
}

export function chanceInput(count) {
  return count === 1 ? { ...inputs.chance, min: 100, example: 100 } : { ...inputs.chance, max: 99.99 };
}

export function validSlotId(id) {
  return typeof id === "string" && /^[A-Za-z][\w-]*$/.test(id);
}

// Expand exponent notation used by JS when displaying an imported number.
export function decimalText(value) {
  const text = String(value);
  if (typeof value !== "number" || !text.includes("e")) return text;
  const [mantissa, exponent] = text.split("e");
  const digits = mantissa.replace(/[-.]/g, "");
  const point = Number(exponent) + 1;
  const sign = value < 0 ? "-" : "";
  if (point <= 0) return sign + "0." + "0".repeat(-point) + digits;
  if (point >= digits.length) return sign + digits.padEnd(point, "0");
  return sign + digits.slice(0, point) + "." + digits.slice(point);
}

function numericSyntax(rule, text, partial) {
  if (rule.kind === "integer") return /^\d+$/.test(text);
  if (!/^(?:\d+(?:\.\d*)?|\.\d*)$/.test(text)) return false;
  if (!partial && text.endsWith(".")) return false;
  const fraction = text.split(".")[1];
  return rule.places == null || !fraction || fraction.length <= rule.places;
}

export function readNumber(rule, value) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const text = decimalText(value).replace(",", ".");
  if (!numericSyntax(rule, text, false)) return null;
  const n = Number(text);
  if (!Number.isFinite(n) || n < (rule.min ?? 0) || n > (rule.max ?? Infinity) || (rule.positive && n <= 0)) return null;
  return n;
}

export const skipRatio = { ...percentage, max: 1 };

// Shift the decimal point before binary conversion (e.g. 0.29% → 0.0029).
export function skipValue(text) {
  if (text === "") return "";
  if (readNumber(inputs.skipChance, text) === null) return null;
  return Number(decimalText(text).replace(",", ".") + "e-2");
}

export function skipText(value) {
  const ratio = readNumber(skipRatio, value);
  return ratio === null ? value : decimalText(Number(decimalText(ratio) + "e2"));
}

export function hasNonFinite(value) {
  if (typeof value === "number") return !Number.isFinite(value);
  return !!value && typeof value === "object" && Object.values(value).some(hasNonFinite);
}

const ms = { d: 86400000, h: 3600000, m: 60000, s: 1000, ms: 1 };

export function durationMs(value) {
  if (typeof value !== "string" || !/^(?:\d+(?:[.,]\d+)?(?:ms|[smhd]))+$/.test(value)) return null;
  let total = 0;
  for (const [, n, unit] of value.matchAll(/(\d+(?:[.,]\d+)?)(ms|[smhd])/g))
    total += Number(n.replace(",", ".")) * ms[unit];
  return Number.isFinite(total) ? total : null;
}

export function validInput(rule, value) {
  if (rule.optional && value === "") return true;
  if (rule.kind === "slotId") return validSlotId(value);
  if (rule.kind === "duration") {
    const n = durationMs(value);
    return n !== null && (!rule.positive || n > 0);
  }
  return readNumber(rule, value) !== null;
}

export function canEdit(rule, value) {
  if (!value) return true;
  if (rule.kind === "slotId") return validSlotId(value);
  if (rule.kind === "duration")
    return /^(?:\d+(?:[.,]\d+)?(?:ms|[smhd]))*(?:\d+(?:[.,]\d*)?)?$/.test(value);
  const text = value.replace(",", ".");
  if (!numericSyntax(rule, text, true)) return false;
  if (text === ".") return true;
  const number = Number(text);
  return Number.isFinite(number) && (rule.max == null || number <= rule.max);
}

export function ageUnit(value, locale) {
  const age = readNumber(integer, value);
  if (locale === "en") return age === 1 ? "year" : "years";
  const form = age === null ? "many" : new Intl.PluralRules("ru").select(age);
  return ({ one: "год", few: "года" })[form] ?? "лет";
}

export function formatDuration(value, locale) {
  let left = durationMs(value);
  if (left === null) return "";
  if (Math.abs(Math.round(left) - left) <= Number.EPSILON * left) left = Math.round(left);
  const units = locale === "ru" ? ["дн.", "ч", "мин", "с", "мс"] : ["d", "h", "min", "s", "ms"];
  const parts = [];
  for (const [i, size] of Object.values(ms).entries()) {
    const amount = size === 1 ? left : Math.floor(left / size);
    if (amount) parts.push(amount.toLocaleString(locale, { maximumSignificantDigits: 12 }) + " " + units[i]);
    left %= size;
  }
  return parts.join(" ") || "0 " + units[3];
}
