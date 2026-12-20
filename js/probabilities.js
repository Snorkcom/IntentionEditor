import { chanceInput, decimalText, positiveDecimal, readNumber } from "./input-rules.js";
import { DEFAULT_WEIGHT } from "./constants.js";

// Keep exact ratios in JSON-safe decimal strings. Round only when displaying.
function gcd(a, b) {
  while (b) [a, b] = [b, a % b];
  return a;
}

export function validWeight(value) {
  return readNumber(positiveDecimal, value) !== null;
}

// Intermediate integer ratios can exceed the range of a JavaScript Number.
export function validRatio(value) {
  return (typeof value === "string" && /^[1-9]\d*$/.test(value)) || validWeight(value);
}

function ratios(items) {
  const values = items.map(i => validRatio(i.weight) ? decimalText(i.weight).replace(",", ".") : "10");
  const places = Math.max(0, ...values.map(v => v.split(".")[1]?.length ?? 0));
  return values.map(v => {
    const [int, fraction = ""] = v.split(".");
    return BigInt(int + fraction.padEnd(places, "0"));
  });
}

function sum(values) {
  return values.reduce((a, b) => a + b, 0n);
}

function apportion(values, units) {
  const total = sum(values);
  const parts = values.map(w => w * units / total);
  const remainders = values.map((w, index) => ({ index, value: w * units % total }));
  remainders.sort((a, b) => Number(b.value - a.value) || a.index - b.index);
  const missing = Number(units - sum(parts));
  for (let k = 0; k < missing; k++) parts[remainders[k].index]++;
  return parts;
}

export function percentages(items) {
  return apportion(ratios(items), 10000n).map(amount => Number(amount) / 100);
}

function setRatios(items, weights) {
  const divisor = weights.reduce(gcd);
  items.forEach((item, index) => {
    item.weight = String(weights[index] / divisor);
    item.explicitWeight = true;
  });
}

// Keep exported integers compatible with game loaders even after many edits.
export function exportWeights(items) {
  if (items.some(i => !validRatio(i.weight))) return null;
  const numbers = items.map(i => readNumber(positiveDecimal, i.weight));
  if (numbers.every((n, i) => n !== null && (typeof items[i].weight === "number" || n <= 2147483647)))
    return numbers;
  const parts = apportion(ratios(items), 1000000000n);
  return parts.map(value => Math.max(1, Number(value)));
}

export function appendVariant(items, item) {
  const previous = ratios(items);
  if (items.length) {
    const weights = previous.map(w => w * BigInt(items.length));
    setRatios([...items, item], [...weights, sum(previous)]);
  }
  items.push(item);
}

export function removeVariant(items, index) {
  if (items.length < 2 || !items[index]) return;
  items.splice(index, 1);
  setRatios(items, ratios(items));
  if (items.length === 1) delete items[0].invalidChance;
}

export function setPercentage(items, index, input) {
  const chance = readNumber(chanceInput(items.length), input);
  if (!items[index] || chance === null) return false;
  const amount = Math.round(chance * 100);
  if (items.length === 1) {
    if (items[0].invalidWeight !== undefined || !validRatio(items[0].weight)) items[0].weight = DEFAULT_WEIGHT;
    delete items[0].invalidWeight;
    delete items[0].invalidChance;
    return true;
  }
  if (amount <= 0 || amount >= 10000) return false;
  const weights = ratios(items);
  const rest = sum(weights) - weights[index];
  setRatios(items, weights.map((w, i) => i === index ? rest * BigInt(amount) : w * BigInt(10000 - amount)));
  delete items[index].invalidWeight;
  delete items[index].invalidChance;
  return true;
}
