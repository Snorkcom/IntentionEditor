import { DICTIONARIES } from "./data/catalog-data.js";

export const CATEGORIES = {
  Friendly: {
    title: { ru: "Дружелюбные", en: "Friendly" },
    description: {
      ru: "Намерения, направленные на помощь другим персонажам и положительное взаимодействие с ними.",
      en: "Intentions focused on helping other characters and interacting with them in positive ways."
    }
  },
  Neutral: {
    title: { ru: "Нейтральные", en: "Neutral" },
    description: {
      ru: "Намерения без выраженной направленности на помощь или противостояние другим персонажам.",
      en: "Intentions with no clear focus on helping or opposing other characters."
    }
  },
  Aggressive: {
    title: { ru: "Агрессивные", en: "Aggressive" },
    description: {
      ru: "Намерения, связанные с соперничеством, конфликтами, нарушением закона или работой на враждебные организации.",
      en: "Intentions involving rivalry, conflict, breaking the law or working for hostile organizations."
    }
  }
};

export const OPERATORS = {
  Equals: { symbol: "=", ru: "Равно", en: "Equal to" },
  NotEquals: { symbol: "≠", ru: "Не равно", en: "Not equal to" },
  GreaterThan: { symbol: ">", ru: "Больше", en: "Greater than" },
  GreaterThanOrEquals: { symbol: "≥", ru: "Больше или равно", en: "Greater than or equal to" },
  LessThan: { symbol: "<", ru: "Меньше", en: "Less than" },
  LessThanOrEquals: { symbol: "≤", ru: "Меньше или равно", en: "Less than or equal to" },
  Contains: { ru: "Содержит", en: "Contains" },
  NotContains: { ru: "Не содержит", en: "Does not contain" }
};

const equality = ["Equals", "NotEquals"];
const numeric = [...equality, "GreaterThan", "GreaterThanOrEquals", "LessThan", "LessThanOrEquals"];
const multiple = ["Contains", "NotContains", ...equality];

export const GLOBAL_FIELDS = {
  CrewCount: { ru: "Численность экипажа", en: "Crew size", type: "int", ops: numeric,
    input: { example: 50, hint: "crewCountHint" } },
  Crew: { ru: "Количество сотрудников по должностям", en: "Crew count by job", type: "map", dict: "jobs", ops: numeric,
    input: { example: 5, hint: "jobCountHint" } },
  Gamemode: { ru: "Режим раунда", en: "Game mode", type: "id", dict: "gameModes", ops: equality },
  AntagCount: { ru: "Количество антагонистов", en: "Antagonist count", type: "int", ops: numeric,
    input: { example: 3, hint: "antagCountHint" } },
  ExlusiveAntagCount: { ru: "Количество влиятельных антагонистов", en: "Exclusive antagonist count", type: "int", ops: numeric,
    input: { example: 2, hint: "exclusiveCountHint" } },
  StationTime: { ru: "Время с начала раунда", en: "Time since round start", type: "duration", ops: numeric,
    input: { example: "30m", hint: "stationTimeHint" } }
};
export const MEMBER_FIELDS = {
  JobField: { ru: "Должность", en: "Job", type: "list", dict: "jobs", ops: multiple },
  DepartmentField: { ru: "Отдел", en: "Department", type: "list", dict: "departments", ops: multiple },
  SpeciesField: { ru: "Раса", en: "Species", type: "list", dict: "species", ops: multiple },
  SexField: { ru: "Пол", en: "Sex", type: "id", dict: "sex", ops: equality },
  AgeField: { ru: "Возраст", en: "Age", type: "int", ops: numeric,
    input: { example: 35, hint: "ageHint", unit: "age" } },
  ComponentField: { ru: "Компонент или черта", en: "Component or trait", type: "list", dict: "traits", ops: multiple },
  AntagRoleField: { ru: "Роль антагониста", en: "Antagonist role", type: "list", dict: "antagRoles", ops: multiple },
  AntagObjectiveField: { ru: "Цель антагониста", en: "Antagonist objective", type: "list", dict: "objectiveTypes", ops: multiple }
};
export const TOKENS = {
  name: { ru: "Имя", en: "Name" },
  department: MEMBER_FIELDS.DepartmentField, sex: MEMBER_FIELDS.SexField,
  species: MEMBER_FIELDS.SpeciesField, age: MEMBER_FIELDS.AgeField, job: MEMBER_FIELDS.JobField
};

export function getField(scope, type) {
  const fields = scope === "globalEntries" ? GLOBAL_FIELDS : MEMBER_FIELDS;
  return Object.hasOwn(fields, type) ? fields[type] : null;
}

export function dictionaryItem(dict, id) {
  return DICTIONARIES[dict]?.find(item => item.id === id);
}

export function dictionaryOptions(dict, locale, query = "", weighted = true) {
  const filter = query.trim().toLowerCase();
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: "base" });
  return DICTIONARIES[dict].filter(item =>
    [item.id, ...Object.values(item.labels)].some(s => s.toLowerCase().includes(filter))
  ).sort((a, b) =>
    Number(b.id.toLowerCase() === filter) - Number(a.id.toLowerCase() === filter)
    || (weighted && (b.displayWeight ?? 0) - (a.displayWeight ?? 0))
    || collator.compare(a.labels[locale] ?? a.id, b.labels[locale] ?? b.id)
    || a.id.localeCompare(b.id)
  );
}
