import {
  rangePresetsContainer,
  expMinInput,
  expMaxInput,
  heightMinInput,
  heightMaxInput,
  weightMinInput,
  weightMaxInput,
  PRESET_HISTORY_KEY,
  MAX_LEARNED_PRESETS,
  MIN_PRESET_RESULTS,
  RANGE_FIELD_KEYS
} from "./dom.js";
import { state, presetChipElements } from "./state.js";
import { createTextElement } from "./card.js";
import { applyFiltersAndSort, getFilterState, matchesNumericRange } from "./filters.js";

function normalizeRangeFields(partial) {
  const fields = {};
  RANGE_FIELD_KEYS.forEach((key) => {
    fields[key] = partial[key] ?? null;
  });
  return fields;
}

function presetKeyFromFields(fields) {
  return RANGE_FIELD_KEYS.map((key) => `${key}=${fields[key] ?? ""}`).join(";");
}

function describeRangePart(label, min, max, unit) {
  const unitSuffix = unit ? ` ${unit}` : "";
  if (min !== null && max !== null) return `${label} ${min}-${max}${unitSuffix}`;
  if (min !== null) return `${label} ≥ ${min}${unitSuffix}`;
  return `${label} ≤ ${max}${unitSuffix}`;
}

function describePresetLabel(fields) {
  const parts = [];
  if (fields.weightMin !== null || fields.weightMax !== null) {
    parts.push(describeRangePart("Peso", fields.weightMin, fields.weightMax, "kg"));
  }
  if (fields.heightMin !== null || fields.heightMax !== null) {
    parts.push(describeRangePart("Altura", fields.heightMin, fields.heightMax, "m"));
  }
  if (fields.expMin !== null || fields.expMax !== null) {
    parts.push(describeRangePart("Exp.", fields.expMin, fields.expMax, ""));
  }
  return parts.join(" · ") || "Preset";
}

const DEFAULT_PRESET_FIELDS = normalizeRangeFields({ weightMax: 10 });
const DEFAULT_PRESET = {
  key: presetKeyFromFields(DEFAULT_PRESET_FIELDS),
  label: "Ligeros ≤ 10 kg",
  filters: DEFAULT_PRESET_FIELDS,
  isDefault: true
};

function getRangeFilterFields(filterState) {
  return normalizeRangeFields(filterState);
}

function hasAnyRangeFilter(fields) {
  return RANGE_FIELD_KEYS.some((key) => fields[key] !== null);
}

function hasInvalidRangeFields(fields) {
  return (
    (fields.expMin !== null && fields.expMax !== null && fields.expMin > fields.expMax) ||
    (fields.heightMin !== null && fields.heightMax !== null && fields.heightMin > fields.heightMax) ||
    (fields.weightMin !== null && fields.weightMax !== null && fields.weightMin > fields.weightMax)
  );
}

function countPokemonForRangeFields(fields) {
  return state.allPokemons.filter(
    (pokemon) =>
      matchesNumericRange(pokemon.baseExperience, fields.expMin, fields.expMax) &&
      matchesNumericRange(pokemon.height, fields.heightMin, fields.heightMax, 10) &&
      matchesNumericRange(pokemon.weight, fields.weightMin, fields.weightMax, 10)
  ).length;
}

export function loadLearnedPresets() {
  try {
    const raw = localStorage.getItem(PRESET_HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLearnedPresets() {
  try {
    localStorage.setItem(PRESET_HISTORY_KEY, JSON.stringify(state.learnedPresets));
  } catch (error) {
    console.warn("No se pudo guardar el historial de presets:", error);
  }
}

export function renderRangePresets() {
  if (!rangePresetsContainer) return;

  const fragment = document.createDocumentFragment();
  presetChipElements.clear();

  [DEFAULT_PRESET, ...state.learnedPresets].forEach((preset) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "preset-chip";
    btn.dataset.key = preset.key;
    btn.appendChild(document.createTextNode(preset.label));

    if (!preset.isDefault && preset.count) {
      const countSpan = createTextElement("span", `(${preset.count})`, "preset-count");
      btn.appendChild(countSpan);
    }

    btn.addEventListener("click", () => applyPreset(preset));
    fragment.appendChild(btn);
    presetChipElements.set(preset.key, btn);
  });

  rangePresetsContainer.replaceChildren(fragment);
  updateActivePresetHighlight(getFilterState());
}

function applyPreset(preset) {
  const fields = preset.filters;
  if (expMinInput) expMinInput.value = fields.expMin ?? "";
  if (expMaxInput) expMaxInput.value = fields.expMax ?? "";
  if (heightMinInput) heightMinInput.value = fields.heightMin ?? "";
  if (heightMaxInput) heightMaxInput.value = fields.heightMax ?? "";
  if (weightMinInput) weightMinInput.value = fields.weightMin ?? "";
  if (weightMaxInput) weightMaxInput.value = fields.weightMax ?? "";
  applyFiltersAndSort();
}

export function updateActivePresetHighlight(filterState) {
  if (presetChipElements.size === 0) return;
  const fields = getRangeFilterFields(filterState);
  const key = hasAnyRangeFilter(fields) && !hasInvalidRangeFields(fields) ? presetKeyFromFields(fields) : null;

  presetChipElements.forEach((chip, presetKey) => {
    chip.classList.toggle("is-active", key !== null && presetKey === key);
  });
}

export function recordPresetIfQualifies() {
  if (!state.isFullIndex) return;

  const filterState = getFilterState();
  const fields = getRangeFilterFields(filterState);
  if (!hasAnyRangeFilter(fields) || hasInvalidRangeFields(fields)) return;

  const key = presetKeyFromFields(fields);
  if (key === DEFAULT_PRESET.key) return;

  const count = countPokemonForRangeFields(fields);
  if (count < MIN_PRESET_RESULTS) return;

  const now = Date.now();
  const existing = state.learnedPresets.find((preset) => preset.key === key);
  if (existing) {
    existing.count = count;
    existing.uses += 1;
    existing.lastUsed = now;
  } else {
    state.learnedPresets.push({
      key,
      filters: fields,
      label: describePresetLabel(fields),
      count,
      uses: 1,
      lastUsed: now
    });
  }

  state.learnedPresets.sort((a, b) => b.uses - a.uses || b.lastUsed - a.lastUsed);
  state.learnedPresets = state.learnedPresets.slice(0, MAX_LEARNED_PRESETS);
  saveLearnedPresets();
  renderRangePresets();
}
