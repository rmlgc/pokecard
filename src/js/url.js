import {
  searchInput,
  defaultFilterSelect,
  rarityFilterSelect,
  searchModeToggle,
  typeMatchToggle,
  sortButtons,
  expMinInput,
  expMaxInput,
  heightMinInput,
  heightMaxInput,
  weightMinInput,
  weightMaxInput,
  STAT_RANGE_GROUPS
} from "./dom.js";
import { state, selectedTypes, selectedGenerations, selectedColors, typeChipElements, generationChipElements, colorChipElements } from "./state.js";
import { getFilterState, NUMERIC_SORT_KEYS, ensureTypeMembersLoaded } from "./filters.js";
import { captureScrollAnchor } from "./grid.js";

export const RANGE_URL_KEYS = [
  ["expmin", expMinInput, "expMin"],
  ["expmax", expMaxInput, "expMax"],
  ["hmin", heightMinInput, "heightMin"],
  ["hmax", heightMaxInput, "heightMax"],
  ["wmin", weightMinInput, "weightMin"],
  ["wmax", weightMaxInput, "weightMax"],
  ...STAT_RANGE_GROUPS.map(({ minInput, minKey }) => [`${minKey.replace("Min", "")}min`.toLowerCase(), minInput, minKey]),
  ...STAT_RANGE_GROUPS.map(({ maxInput, maxKey }) => [`${maxKey.replace("Max", "")}max`.toLowerCase(), maxInput, maxKey])
];

// Claves de URL que corresponden a filtros de estadísticas base: solo
// existen en modo índice completo (isFullIndex); en modo REST, pokemon.stats
// nunca se rellena, así que hidratarlas forzaría 0 resultados silenciosamente
// (ver guardia en applyStateFromUrl).
export const STAT_URL_KEYS = new Set(STAT_RANGE_GROUPS.flatMap(({ minKey, maxKey }) => [minKey, maxKey]));

function resolveShareTargetId(includeScrollAnchor, overrideTargetId) {
  if (overrideTargetId !== undefined) return overrideTargetId;
  if (state.searchMode === "jump" && state.currentMatchId !== null) return state.currentMatchId;
  if (!includeScrollAnchor) return null;
  const anchor = captureScrollAnchor();
  return anchor ? anchor.id : null;
}

export function buildUrlParams(includeScrollAnchor, overrideTargetId) {
  const params = new URLSearchParams();

  const rawQuery = (searchInput?.value || "").trim();
  if (rawQuery) params.set("q", rawQuery);

  if (selectedTypes.size > 0) params.set("types", Array.from(selectedTypes).join(","));
  if (state.typeMatchMode !== "and") params.set("tmode", state.typeMatchMode);
  if (state.searchMode !== "filter") params.set("smode", state.searchMode);
  if (selectedGenerations.size > 0) params.set("gen", Array.from(selectedGenerations).join(","));
  if (selectedColors.size > 0) params.set("color", Array.from(selectedColors).join(","));

  if (state.currentSort.key !== "id" || state.currentSort.descending) params.set("sort", state.currentSort.key);
  if (state.currentSort.descending) params.set("dir", "desc");

  const defaultMode = defaultFilterSelect?.value || "all";
  if (defaultMode !== "all") params.set("def", defaultMode);

  const rarity = rarityFilterSelect?.value || "all";
  if (rarity !== "all") params.set("rarity", rarity);

  // Reutiliza el estado de filtros ya calculado por el applyFiltersAndSort más
  // reciente (lastFilterState) en vez de releer y reparsear los mismos seis
  // inputs de rango con parseOptionalNumber: applyFiltersAndSort ya lo hizo
  // vía getFilterState() en esta misma pasada. Si por algo se llama antes de
  // que exista (no debería tras la inicialización), cae de vuelta a parsear
  // los inputs directamente.
  const rangeState = state.lastFilterState || getFilterState();
  RANGE_URL_KEYS.forEach(([key, , stateKey]) => {
    const value = rangeState[stateKey];
    if (value !== null && value !== undefined) params.set(key, String(value));
  });

  const targetId = resolveShareTargetId(includeScrollAnchor, overrideTargetId);
  if (targetId !== null) params.set("poke", String(targetId));

  return params;
}

export function syncUrlWithState(includeScrollAnchor = false, overrideTargetId) {
  if (!state.urlSyncEnabled) return;

  const query = buildUrlParams(includeScrollAnchor, overrideTargetId).toString();
  const newUrl = `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`;
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (newUrl !== currentUrl) {
    window.history.replaceState(null, "", newUrl);
  }
}

export async function applyStateFromUrl() {
  const params = new URLSearchParams(window.location.search);
  if (Array.from(params.keys()).length === 0) return null;

  const rawQuery = params.get("q");
  if (rawQuery !== null && searchInput) searchInput.value = rawQuery;

  const typesParam = params.get("types");
  const typeLoadPromises = [];
  if (typesParam) {
    typesParam
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean)
      .forEach((typeName) => {
        const chip = typeChipElements.get(typeName);
        if (!chip) return;
        selectedTypes.add(typeName);
        chip.classList.add("is-active");
        chip.setAttribute("aria-pressed", "true");
        // En modo REST fallback, el chip activo no basta: hay que poblar
        // typeMembersCache igual que haría un clic manual (handleTypeChipClick),
        // o el filtrado real no encontrará casi ningún Pokémon hasta que se
        // carguen detalles individuales por scroll.
        typeLoadPromises.push(ensureTypeMembersLoaded(typeName, chip));
      });
  }
  if (typeLoadPromises.length) await Promise.all(typeLoadPromises);

  const genParam = params.get("gen");
  if (genParam) {
    genParam
      .split(",")
      .map((g) => g.trim().toLowerCase())
      .filter(Boolean)
      .forEach((generationKey) => {
        const chip = generationChipElements.get(generationKey);
        if (!chip) return;
        selectedGenerations.add(generationKey);
        chip.classList.add("is-active");
        chip.setAttribute("aria-pressed", "true");
      });
  }

  const colorParam = params.get("color");
  if (colorParam) {
    colorParam
      .split(",")
      .map((c) => c.trim().toLowerCase())
      .filter(Boolean)
      .forEach((colorName) => {
        const chip = colorChipElements.get(colorName);
        if (!chip) return;
        selectedColors.add(colorName);
        chip.classList.add("is-active");
        chip.setAttribute("aria-pressed", "true");
      });
  }

  // Rareza y rangos de stats solo existen en modo índice completo (GraphQL);
  // en modo REST, pokemon.rarity/pokemon.stats quedan null para todos, así
  // que hidratar estos parámetros filtraría en silencio hasta 0 resultados
  // (ver descripción de STAT_URL_KEYS).
  const rarityParam = params.get("rarity");
  if (state.isFullIndex && rarityParam && rarityFilterSelect && ["normal", "legendary", "mythical"].includes(rarityParam)) {
    rarityFilterSelect.value = rarityParam;
  }

  const tmodeParam = params.get("tmode");
  if (tmodeParam === "or" || tmodeParam === "and") {
    state.typeMatchMode = tmodeParam;
    typeMatchToggle?.querySelectorAll(".type-match-btn").forEach((btn) => {
      const isActive = btn.dataset.mode === state.typeMatchMode;
      btn.classList.toggle("is-active", isActive);
      btn.setAttribute("aria-pressed", String(isActive));
    });
  }

  const smodeParam = params.get("smode");
  if (smodeParam === "jump" || smodeParam === "filter") {
    state.searchMode = smodeParam;
    searchModeToggle?.querySelectorAll(".search-mode-btn").forEach((btn) => {
      const isActive = btn.dataset.mode === state.searchMode;
      btn.classList.toggle("is-active", isActive);
      btn.setAttribute("aria-pressed", String(isActive));
    });
  }

  const sortParam = params.get("sort");
  if (sortParam === "name" || sortParam === "id" || NUMERIC_SORT_KEYS.has(sortParam)) {
    state.currentSort = { key: sortParam, descending: params.get("dir") === "desc" };
    sortButtons.forEach((btn) => {
      const isActive = btn.dataset.sort === state.currentSort.key;
      btn.classList.toggle("is-active", isActive);
      btn.setAttribute("aria-pressed", String(isActive));
      btn.dataset.dir = isActive ? (state.currentSort.descending ? "desc" : "asc") : "";
    });
  }

  const defaultModeParam = params.get("def");
  if (defaultModeParam && defaultFilterSelect) defaultFilterSelect.value = defaultModeParam;

  RANGE_URL_KEYS.forEach(([key, input, stateKey]) => {
    if (!state.isFullIndex && STAT_URL_KEYS.has(stateKey)) return;
    const value = params.get(key);
    if (value !== null && input) input.value = value;
  });

  const targetParam = params.get("poke");
  if (targetParam === null) return null;
  const targetId = Number(targetParam);
  return Number.isFinite(targetId) ? targetId : null;
}
