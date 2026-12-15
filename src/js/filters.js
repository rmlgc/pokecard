import {
  searchInput,
  defaultFilterSelect,
  rarityFilterSelect,
  expMinInput,
  expMaxInput,
  heightMinInput,
  heightMaxInput,
  weightMinInput,
  weightMaxInput,
  STAT_DEFS,
  STAT_RANGE_GROUPS,
  ALL_RANGE_GROUPS,
  activeFiltersBadge,
  typeFiltersContainer,
  typeLoadingHint,
  generationFiltersContainer,
  colorFiltersContainer,
  filterDrawer,
  loadMoreBtn,
  BATCH_LOAD_SIZE,
  TYPE_API_URL
} from "./dom.js";
import { createTextElement } from "./card.js";
import {
  state,
  selectedTypes,
  selectedGenerations,
  selectedColors,
  typeMembersCache,
  typeChipElements,
  typeChipCountElements,
  generationChipElements,
  generationChipCountElements,
  colorChipElements,
  colorChipCountElements
} from "./state.js";
import { fetchJson } from "./api.js";
import { updateActivePresetHighlight } from "./presets.js";
import { captureScrollAnchor, syncGridWithFiltered, processLoadQueue } from "./grid.js";
import { jumpToMatchIndex, resolveMatchSelection, updateSearchMatchNavUI } from "./search.js";
import { syncUrlWithState } from "./url.js";
import { loadQueue } from "./state.js";

function parseOptionalNumber(input) {
  if (!input || input.value.trim() === "") return null;
  const num = Number(input.value);
  return Number.isFinite(num) ? num : null;
}

function normalizeSearchText(text) {
  return text.trim().toLowerCase().replace(/\s+/g, "-");
}

export function getFilterState() {
  const rawQuery = (searchInput?.value || "").trim().toLowerCase();
  const isExactId = rawQuery.startsWith("#");
  const filterState = {
    query: isExactId ? "" : normalizeSearchText(rawQuery),
    exactId: isExactId ? rawQuery.slice(1).trim() : null,
    defaultMode: defaultFilterSelect?.value || "all",
    rarity: rarityFilterSelect?.value || "all",
    expMin: parseOptionalNumber(expMinInput),
    expMax: parseOptionalNumber(expMaxInput),
    heightMin: parseOptionalNumber(heightMinInput),
    heightMax: parseOptionalNumber(heightMaxInput),
    weightMin: parseOptionalNumber(weightMinInput),
    weightMax: parseOptionalNumber(weightMaxInput)
  };
  STAT_RANGE_GROUPS.forEach(({ minInput, maxInput, minKey, maxKey }) => {
    filterState[minKey] = parseOptionalNumber(minInput);
    filterState[maxKey] = parseOptionalNumber(maxInput);
  });
  return filterState;
}

export function hasDetailFilter(filterState) {
  return (
    filterState.defaultMode !== "all" ||
    filterState.rarity !== "all" ||
    filterState.expMin !== null ||
    filterState.expMax !== null ||
    filterState.heightMin !== null ||
    filterState.heightMax !== null ||
    filterState.weightMin !== null ||
    filterState.weightMax !== null ||
    STAT_DEFS.some(({ minKey, maxKey }) => filterState[minKey] !== null || filterState[maxKey] !== null)
  );
}

export function countActiveFilters(filterState) {
  let count = selectedTypes.size + selectedGenerations.size + selectedColors.size;
  if (filterState.query || filterState.exactId) count += 1;
  if (filterState.defaultMode !== "all") count += 1;
  if (filterState.rarity !== "all") count += 1;
  if (filterState.expMin !== null || filterState.expMax !== null) count += 1;
  if (filterState.heightMin !== null || filterState.heightMax !== null) count += 1;
  if (filterState.weightMin !== null || filterState.weightMax !== null) count += 1;
  STAT_DEFS.forEach(({ minKey, maxKey }) => {
    if (filterState[minKey] !== null || filterState[maxKey] !== null) count += 1;
  });
  return count;
}

export function updateFilterBadge(filterState) {
  if (!activeFiltersBadge) return;
  const count = countActiveFilters(filterState);
  activeFiltersBadge.textContent = String(count);
  activeFiltersBadge.hidden = count === 0;
}

export function validateRangeInputs(filterState) {
  ALL_RANGE_GROUPS.forEach(({ minInput, maxInput, warning, minKey, maxKey }) => {
    if (!minInput || !maxInput) return;
    const min = filterState ? filterState[minKey] : parseOptionalNumber(minInput);
    const max = filterState ? filterState[maxKey] : parseOptionalNumber(maxInput);
    const isInvalid = min !== null && max !== null && min > max;

    minInput.classList.toggle("is-invalid", isInvalid);
    maxInput.classList.toggle("is-invalid", isInvalid);
    if (warning) warning.hidden = !isInvalid;
  });
}

export function matchesNumericRange(rawValue, min, max, scale = 1) {
  if (min === null && max === null) return true;
  if (rawValue === null || rawValue === undefined) return false;
  const numericValue = rawValue / scale;
  if (!Number.isFinite(numericValue)) return false;
  if (min !== null && numericValue < min) return false;
  if (max !== null && numericValue > max) return false;
  return true;
}

function pokemonMatchesTypeName(pokemon, typeName) {
  const cachedSet = typeMembersCache.get(typeName);
  return cachedSet ? cachedSet.has(pokemon.slug) : pokemon.typesSet.has(typeName);
}

export function pokemonMatchesTextQuery(pokemon, filterState) {
  if (filterState.exactId !== null) {
    return Boolean(filterState.exactId) && pokemon.idStr === filterState.exactId;
  }
  if (!filterState.query) return true;

  return (
    pokemon.slug.includes(filterState.query) ||
    pokemon.idStr.includes(filterState.query) ||
    pokemon.orderStr.includes(filterState.query) ||
    pokemon.typesText.includes(filterState.query)
  );
}

export function activeStatDefs(filterState) {
  return STAT_DEFS.filter(({ minKey, maxKey }) => filterState[minKey] !== null || filterState[maxKey] !== null);
}

export function pokemonMatchesDetailFilters(pokemon, filterState, requireDetailFields, statDefs = STAT_DEFS) {
  if (requireDetailFields && !pokemon.loaded) {
    return false;
  }

  if (filterState.defaultMode !== "all" && String(pokemon.isDefault) !== filterState.defaultMode) {
    return false;
  }

  if (filterState.rarity !== "all" && pokemon.rarity !== filterState.rarity) {
    return false;
  }

  if (!matchesNumericRange(pokemon.baseExperience, filterState.expMin, filterState.expMax)) {
    return false;
  }

  if (!matchesNumericRange(pokemon.height, filterState.heightMin, filterState.heightMax, 10)) {
    return false;
  }

  if (!matchesNumericRange(pokemon.weight, filterState.weightMin, filterState.weightMax, 10)) {
    return false;
  }

  for (const { key, minKey, maxKey } of statDefs) {
    const statValue = pokemon.stats ? pokemon.stats[key] : null;
    if (!matchesNumericRange(statValue, filterState[minKey], filterState[maxKey])) return false;
  }

  return true;
}

export function pokemonMatchesTypeFilter(pokemon) {
  if (selectedTypes.size === 0) return true;
  return state.typeMatchMode === "or" ? pokemonMatchesAnySelectedType(pokemon) : pokemonMatchesAllSelectedTypes(pokemon);
}

export function pokemonMatchesGenerationFilter(pokemon) {
  return selectedGenerations.size === 0 || (pokemon.generation !== null && selectedGenerations.has(pokemon.generation));
}

export function pokemonMatchesColorFilter(pokemon) {
  return selectedColors.size === 0 || (pokemon.color !== null && selectedColors.has(pokemon.color));
}

function pokemonMatchesNonTypeFilters(pokemon, filterState, requireDetailFields, statDefs = STAT_DEFS) {
  return (
    pokemonMatchesTextQuery(pokemon, filterState) &&
    pokemonMatchesDetailFilters(pokemon, filterState, requireDetailFields, statDefs)
  );
}

function pokemonMatchesAnySelectedType(pokemon) {
  for (const typeName of selectedTypes) {
    if (pokemonMatchesTypeName(pokemon, typeName)) return true;
  }
  return false;
}

function pokemonMatchesAllSelectedTypes(pokemon) {
  for (const typeName of selectedTypes) {
    if (!pokemonMatchesTypeName(pokemon, typeName)) return false;
  }
  return true;
}

export function pokemonMatchesFilters(pokemon, filterState, requireDetailFields, statDefs = STAT_DEFS) {
  if (!pokemonMatchesNonTypeFilters(pokemon, filterState, requireDetailFields, statDefs)) return false;
  return (
    pokemonMatchesTypeFilter(pokemon) &&
    pokemonMatchesGenerationFilter(pokemon) &&
    pokemonMatchesColorFilter(pokemon)
  );
}

export const NUMERIC_SORT_KEYS = new Set(["order", "base_experience", "height", "weight"]);

export function comparePokemonData(a, b) {
  const direction = state.currentSort.descending ? -1 : 1;

  if (state.currentSort.key === "name") {
    const slugA = a.slug;
    const slugB = b.slug;
    const ordinal = slugA < slugB ? -1 : slugA > slugB ? 1 : 0;
    return ordinal * direction;
  }

  if (NUMERIC_SORT_KEYS.has(state.currentSort.key)) {
    const prop = state.currentSort.key === "base_experience" ? "baseExperience" : state.currentSort.key;
    const valA = a[prop];
    const valB = b[prop];
    const hasA = valA !== null && valA !== undefined;
    const hasB = valB !== null && valB !== undefined;

    if (!hasA && !hasB) return a.id - b.id;
    if (!hasA) return 1;
    if (!hasB) return -1;

    const diff = (valA - valB) * direction;
    return diff !== 0 ? diff : a.id - b.id;
  }

  return (a.id - b.id) * direction;
}

// Para cada chip, el conteo mostrado es "cuántos resultados quedarían si
// además se seleccionara este chip", combinando con la selección actual vía
// el modo Y/O. Así, si ya hay un tipo seleccionado en modo Y, un chip de un
// tipo que no comparte ningún Pokémon con la selección actual muestra (0) en
// vez de un conteo global engañoso que invita a un filtrado sin resultados.
export function applyTypeChipCounts(nonTypeMatches, typeMatchIds = null) {
  if (typeChipElements.size === 0) return;

  const extraCounts = new Map();
  let baseCount = 0;

  for (const pokemon of nonTypeMatches) {
    // Si el llamador ya calculó, en el mismo recorrido que produjo
    // nonTypeMatches, si este Pokémon coincide con la selección de tipo
    // actual (ver applyFiltersAndSort), se reutiliza ese resultado en vez de
    // volver a invocar pokemonMatchesAllSelectedTypes/pokemonMatchesAnySelectedType.
    const matchesCurrentTypeSelection = typeMatchIds ? typeMatchIds.has(pokemon.id) : null;
    if (state.typeMatchMode === "and") {
      const matches = matchesCurrentTypeSelection ?? pokemonMatchesAllSelectedTypes(pokemon);
      if (selectedTypes.size > 0 && !matches) continue;
      for (const typeName of pokemon.typesSet) {
        extraCounts.set(typeName, (extraCounts.get(typeName) || 0) + 1);
      }
    } else {
      const matches = matchesCurrentTypeSelection ?? pokemonMatchesAnySelectedType(pokemon);
      if (selectedTypes.size > 0 && matches) {
        baseCount += 1;
        continue;
      }
      for (const typeName of pokemon.typesSet) {
        extraCounts.set(typeName, (extraCounts.get(typeName) || 0) + 1);
      }
    }
  }

  typeChipElements.forEach((chip, typeName) => {
    const count = (extraCounts.get(typeName) || 0) + baseCount;
    const countEl = typeChipCountElements.get(typeName);
    if (countEl) countEl.textContent = `(${count})`;
    chip.dataset.zero = String(count === 0 && !chip.classList.contains("is-active"));
  });
}

// Misma idea que applyTypeChipCounts, pero para grupos de un único valor por
// Pokémon (generación, color): seleccionar más de uno dentro del grupo es
// siempre O (un Pokémon solo puede tener una generación o un color), así que
// "añadir este chip" nunca reduce lo ya incluido, solo puede sumarle lo nuevo.
export function applySingleValueChipCounts(chipElements, countElements, selectedSet, getValue, baseMatches) {
  if (chipElements.size === 0) return;

  const extraCounts = new Map();
  let baseCount = 0;

  for (const pokemon of baseMatches) {
    const value = getValue(pokemon);
    if (!value) continue;
    if (selectedSet.size > 0 && selectedSet.has(value)) {
      baseCount += 1;
      continue;
    }
    extraCounts.set(value, (extraCounts.get(value) || 0) + 1);
  }

  chipElements.forEach((chip, key) => {
    const count = (extraCounts.get(key) || 0) + baseCount;
    const countEl = countElements.get(key);
    if (countEl) countEl.textContent = `(${count})`;
    chip.dataset.zero = String(count === 0 && !chip.classList.contains("is-active"));
  });
}

export function refreshDrawerVisuals(filterState, nonTypeMatches, nonGenerationMatches, nonColorMatches, nonTypeMatchesTypeMatchIds = null) {
  applyTypeChipCounts(nonTypeMatches, nonTypeMatchesTypeMatchIds);
  applySingleValueChipCounts(
    generationChipElements,
    generationChipCountElements,
    selectedGenerations,
    (pokemon) => pokemon.generation,
    nonGenerationMatches
  );
  applySingleValueChipCounts(
    colorChipElements,
    colorChipCountElements,
    selectedColors,
    (pokemon) => pokemon.color,
    nonColorMatches
  );
  updateActivePresetHighlight(filterState);
}

export function applyFiltersAndSort() {
  const filterState = getFilterState();
  updateFilterBadge(filterState);
  validateRangeInputs(filterState);

  const requireDetails = hasDetailFilter(filterState);
  const statDefs = activeStatDefs(filterState);
  const activeQuery = Boolean(filterState.query || filterState.exactId);
  const wantsJump = state.searchMode === "jump" && activeQuery;
  const scrollAnchor = wantsJump ? null : captureScrollAnchor();

  const attributeMatches = state.allPokemons.filter((pokemon) =>
    pokemonMatchesDetailFilters(pokemon, filterState, requireDetails, statDefs)
  );

  const textMatches =
    wantsJump || !activeQuery
      ? attributeMatches
      : attributeMatches.filter((pokemon) => pokemonMatchesTextQuery(pokemon, filterState));

  // textMatches ya aplica atributos (incl. rareza y estadísticas) y texto,
  // pero aún no tipo/generación/color: cada uno de esos tres grupos se aplica
  // o se omite por separado para poder enseñar, en los chips de cada grupo,
  // el conteo que resultaría de sumar ese chip a la selección actual (ver
  // applyTypeChipCounts/applySingleValueChipCounts) sin recorrer el catálogo
  // completo desde cero por cada grupo. selectedTypes/typeMatchMode (y las
  // selecciones de generación/color) no cambian dentro de esta pasada, así
  // que cada predicado se evalúa una sola vez por Pokémon y se reutiliza para
  // las distintas combinaciones, en vez de volver a invocar las funciones de
  // coincidencia hasta 2-3 veces sobre la misma lista.
  const isDrawerOpen = Boolean(filterDrawer?.classList.contains("is-open"));
  const nonTypeMatches = [];
  // Conserva, por id, el `matchesType` ya calculado en este mismo recorrido
  // para los Pokémon de nonTypeMatches, de forma que applyTypeChipCounts (que
  // recorre nonTypeMatches de nuevo para los conteos de los chips) no tenga
  // que volver a invocar pokemonMatchesAllSelectedTypes/pokemonMatchesAnySelectedType
  // sobre el mismo Pokémon.
  const nonTypeMatchesTypeMatchIds = isDrawerOpen ? new Set() : null;
  const nonGenerationMatchesBuilder = isDrawerOpen ? [] : null;
  const nonColorMatchesBuilder = isDrawerOpen ? [] : null;
  const typeMatchesBuilder = [];
  textMatches.forEach((pokemon) => {
    const matchesType = pokemonMatchesTypeFilter(pokemon);
    const matchesGeneration = pokemonMatchesGenerationFilter(pokemon);
    const matchesColor = pokemonMatchesColorFilter(pokemon);
    if (matchesGeneration && matchesColor) {
      nonTypeMatches.push(pokemon);
      if (matchesType) {
        typeMatchesBuilder.push(pokemon);
        if (isDrawerOpen) nonTypeMatchesTypeMatchIds.add(pokemon.id);
      }
    }
    if (isDrawerOpen) {
      if (matchesType && matchesColor) nonGenerationMatchesBuilder.push(pokemon);
      if (matchesType && matchesGeneration) nonColorMatchesBuilder.push(pokemon);
    }
  });

  state.filteredPokemons = typeMatchesBuilder.sort(comparePokemonData);

  state.searchMatches = wantsJump ? state.filteredPokemons.filter((pokemon) => pokemonMatchesTextQuery(pokemon, filterState)) : [];

  state.lastFilterState = filterState;
  state.lastNonTypeMatches = nonTypeMatches;
  state.lastTextMatches = textMatches;
  // lastNonGenerationMatches/lastNonColorMatches solo alimentan el conteo en
  // vivo de los chips de Generación/Color dentro del drawer de filtros
  // (refreshDrawerVisuals). Con el drawer cerrado -- el caso más común
  // mientras se escribe en el buscador o se hace scroll -- calcularlos aquí
  // sería recorrer el catálogo completo dos veces por cada cambio de filtro
  // sin que nadie los lea; en su lugar se marcan "stale" y setDrawerOpen los
  // recalcula una sola vez, justo al reabrir el panel.
  if (isDrawerOpen) {
    state.lastNonGenerationMatches = nonGenerationMatchesBuilder;
    state.lastNonColorMatches = nonColorMatchesBuilder;
    state.nonGenerationColorMatchesStale = false;
    refreshDrawerVisuals(filterState, nonTypeMatches, state.lastNonGenerationMatches, state.lastNonColorMatches, nonTypeMatchesTypeMatchIds);
  } else {
    state.nonGenerationColorMatchesStale = true;
  }

  syncGridWithFiltered(scrollAnchor);

  if (wantsJump) {
    jumpToMatchIndex(resolveMatchSelection());
  } else {
    state.currentMatchId = null;
    state.lastJumpedId = null;
    updateSearchMatchNavUI(activeQuery, -1);
  }

  // Tras el filtrado, el "poke" compartible debe reflejar la carta que quedó
  // visible (la misma que syncGridWithFiltered acaba de anclar), no borrarse
  // hasta que el usuario vuelva a hacer scroll. En modo Saltar, resolveShareTargetId
  // sigue priorizando currentMatchId por encima del ancla de scroll.
  //
  // Reutilizamos el scrollAnchor ya calculado arriba en vez de dejar que
  // resolveShareTargetId vuelva a llamar captureScrollAnchor() (otro recorrido
  // completo de gridMuuri.getItems() + getBoundingClientRect por carta). Solo
  // es válido como override si sigue presente en filteredPokemons: si el
  // filtro lo sacó de la lista, syncGridWithFiltered no lo usó para restaurar
  // el scroll (hasAnchor queda false) y la vista física pudo quedar en
  // cualquier otra carta, así que dejamos que se recalcule desde cero.
  const anchorStillVisible = !wantsJump && scrollAnchor && state.lastAnchorStillPresent;
  syncUrlWithState(!wantsJump, anchorStillVisible ? scrollAnchor.id : undefined);
}

export function scheduleFilterRefresh() {
  if (state.isFullIndex) return;
  clearTimeout(state.filterRefreshTimer);
  state.filterRefreshTimer = setTimeout(() => {
    const filterState = getFilterState();
    if (hasDetailFilter(filterState) || NUMERIC_SORT_KEYS.has(state.currentSort.key)) {
      applyFiltersAndSort();
    }
  }, 180);
}

// Puebla typeMembersCache para `typeName` vía fetch a typeUrl (modo REST
// fallback); en modo GraphQL (isFullIndex) o si ya está en cache, no hace
// nada. Compartido por handleTypeChipClick (clic manual) y applyStateFromUrl
// (hidratación de ?types= al abrir un enlace), para que ambos caminos dejen
// el cache en el mismo estado antes de filtrar.
export async function ensureTypeMembersLoaded(typeName, button) {
  if (state.isFullIndex) return;
  const typeUrl = button?.dataset.url;
  if (!typeUrl || typeMembersCache.has(typeName)) return;

  if (typeLoadingHint) typeLoadingHint.textContent = `Cargando tipo ${typeName}...`;
  if (button) button.disabled = true;
  try {
    const typeData = await fetchJson(typeUrl);
    const members = new Set(
      (typeData.pokemon || []).map((entry) => entry.pokemon.name.toLowerCase())
    );
    typeMembersCache.set(typeName, members);
  } catch (error) {
    selectedTypes.delete(typeName);
    button?.classList.remove("is-active");
    button?.setAttribute("aria-pressed", "false");
    console.error(`Error al cargar el tipo ${typeName}:`, error);
  } finally {
    if (button) button.disabled = false;
    if (typeLoadingHint) typeLoadingHint.textContent = "";
  }
}

async function handleTypeChipClick(button) {
  const typeName = button.dataset.type;
  if (!typeName) return;

  if (selectedTypes.has(typeName)) {
    selectedTypes.delete(typeName);
    button.classList.remove("is-active");
    button.setAttribute("aria-pressed", "false");
    applyFiltersAndSort();
    return;
  }

  selectedTypes.add(typeName);
  button.classList.add("is-active");
  button.setAttribute("aria-pressed", "true");

  await ensureTypeMembersLoaded(typeName, button);

  applyFiltersAndSort();
}

export function renderTypeChips(typeEntries) {
  if (!typeFiltersContainer) return;
  const fragment = document.createDocumentFragment();
  typeChipElements.clear();
  typeChipCountElements.clear();

  typeEntries.forEach(({ name, url = "" }) => {
    const typeName = name.toLowerCase();
    const button = createTextElement("button", typeName, `type-chip type-${typeName}`);
    button.type = "button";
    button.dataset.type = typeName;
    if (url) button.dataset.url = url;
    button.setAttribute("aria-pressed", "false");
    const countEl = createTextElement("span", "", "type-count");
    button.appendChild(countEl);
    button.addEventListener("click", () => handleTypeChipClick(button));
    fragment.appendChild(button);
    typeChipElements.set(typeName, button);
    typeChipCountElements.set(typeName, countEl);
  });

  typeFiltersContainer.replaceChildren(fragment);
}

function handleSingleValueChipClick(button, key, selectedSet) {
  if (selectedSet.has(key)) {
    selectedSet.delete(key);
    button.classList.remove("is-active");
    button.setAttribute("aria-pressed", "false");
  } else {
    selectedSet.add(key);
    button.classList.add("is-active");
    button.setAttribute("aria-pressed", "true");
  }
  applyFiltersAndSort();
}

// Generación y color solo están disponibles en modo índice completo
// (GraphQL): el fallback REST no trae esos datos sin llamadas extra por
// Pokémon, así que estos chips se renderizan una sola vez tras cargar el
// índice y sus secciones permanecen ocultas en modo REST (ver initializeTable).
// Orden cronológico de generaciones (números romanos i..ix); un sort()
// lexicográfico por defecto colocaría "ix" justo después de "iv" en vez de
// al final, porque compara carácter a carácter ('i' < 'v').
const GENERATION_ORDER = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"];

export function renderGenerationChips(pokemons) {
  if (!generationFiltersContainer) return;
  const seen = new Map();
  pokemons.forEach((pokemon) => {
    if (pokemon.generation && !seen.has(pokemon.generation)) {
      seen.set(pokemon.generation, pokemon.region);
    }
  });

  const fragment = document.createDocumentFragment();
  generationChipElements.clear();
  generationChipCountElements.clear();

  Array.from(seen.keys())
    .sort((a, b) => {
      const indexA = GENERATION_ORDER.indexOf(a);
      const indexB = GENERATION_ORDER.indexOf(b);
      if (indexA === -1 || indexB === -1) return a.localeCompare(b);
      return indexA - indexB;
    })
    .forEach((generationKey) => {
      const region = seen.get(generationKey);
      const regionLabel = region ? region.charAt(0).toUpperCase() + region.slice(1) : "";
      const label = `${generationKey.toUpperCase()}${regionLabel ? ` · ${regionLabel}` : ""}`;
      const button = createTextElement("button", label, "type-chip");
      button.type = "button";
      button.dataset.generation = generationKey;
      button.setAttribute("aria-pressed", "false");
      const countEl = createTextElement("span", "", "type-count");
      button.appendChild(countEl);
      button.addEventListener("click", () => handleSingleValueChipClick(button, generationKey, selectedGenerations));
      fragment.appendChild(button);
      generationChipElements.set(generationKey, button);
      generationChipCountElements.set(generationKey, countEl);
    });

  generationFiltersContainer.replaceChildren(fragment);
}

export function renderColorChips(pokemons) {
  if (!colorFiltersContainer) return;
  const uniqueColors = Array.from(new Set(pokemons.map((pokemon) => pokemon.color).filter(Boolean))).sort();

  const fragment = document.createDocumentFragment();
  colorChipElements.clear();
  colorChipCountElements.clear();

  uniqueColors.forEach((colorName) => {
    const button = createTextElement("button", colorName, `type-chip color-${colorName}`);
    button.type = "button";
    button.dataset.color = colorName;
    button.setAttribute("aria-pressed", "false");
    const countEl = createTextElement("span", "", "type-count");
    button.appendChild(countEl);
    button.addEventListener("click", () => handleSingleValueChipClick(button, colorName, selectedColors));
    fragment.appendChild(button);
    colorChipElements.set(colorName, button);
    colorChipCountElements.set(colorName, countEl);
  });

  colorFiltersContainer.replaceChildren(fragment);
}

export async function loadTypeFiltersFromRest() {
  try {
    const data = await fetchJson(TYPE_API_URL);
    renderTypeChips(data.results || []);
  } catch (error) {
    if (typeLoadingHint) typeLoadingHint.textContent = "No se pudieron cargar los tipos.";
    console.error("Error al cargar tipos de Pokémon:", error);
  }
}

export function enqueueBatchLoad() {
  if (state.isFullIndex) return;

  const filterState = getFilterState();
  const statDefs = activeStatDefs(filterState);
  const candidates = state.allPokemons
    .filter((pokemon) => pokemonMatchesFilters(pokemon, filterState, false, statDefs) && !pokemon.loaded)
    .slice(0, BATCH_LOAD_SIZE);

  if (candidates.length === 0) {
    if (loadMoreBtn) {
      loadMoreBtn.textContent = "Sin más cartas pendientes";
      loadMoreBtn.disabled = true;
    }
    return;
  }

  const cardById = new Map();
  state.gridMuuri?.getItems().forEach((item) => {
    const el = item.getElement();
    const pokemon = el.__pokemon;
    const id = pokemon ? pokemon.id : Number(el.dataset.id);
    cardById.set(id, el);
  });

  candidates.forEach((pokemon) => {
    const card = cardById.get(pokemon.id) || null;
    if (card) state.cardObserver?.unobserve(card);
    loadQueue.push({ pokemon, card, force: true });
  });

  processLoadQueue();
}

export function resetAllFilters() {
  if (searchInput) searchInput.value = "";
  if (defaultFilterSelect) defaultFilterSelect.value = "all";
  if (rarityFilterSelect) rarityFilterSelect.value = "all";
  [expMinInput, expMaxInput, heightMinInput, heightMaxInput, weightMinInput, weightMaxInput].forEach((input) => {
    if (input) input.value = "";
  });
  STAT_RANGE_GROUPS.forEach(({ minInput, maxInput }) => {
    if (minInput) minInput.value = "";
    if (maxInput) maxInput.value = "";
  });

  selectedTypes.clear();
  typeChipElements.forEach((chip) => {
    chip.classList.remove("is-active");
    chip.setAttribute("aria-pressed", "false");
  });

  selectedGenerations.clear();
  generationChipElements.forEach((chip) => {
    chip.classList.remove("is-active");
    chip.setAttribute("aria-pressed", "false");
  });

  selectedColors.clear();
  colorChipElements.forEach((chip) => {
    chip.classList.remove("is-active");
    chip.setAttribute("aria-pressed", "false");
  });

  applyFiltersAndSort();
}
