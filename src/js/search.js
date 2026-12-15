import { searchMatchNav, searchMatchCounter, searchMatchPrevBtn, searchMatchNextBtn, PAGE_SIZE, table } from "./dom.js";
import { state } from "./state.js";
import { diffSyncGrid } from "./grid.js";

export function updateSearchMatchNavUI(activeQuery, idx) {
  if (!searchMatchNav) return;

  const show = state.searchMode === "jump" && activeQuery;
  searchMatchNav.hidden = !show;
  if (!show) return;

  const total = state.searchMatches.length;
  if (searchMatchCounter) {
    searchMatchCounter.textContent = total === 0 ? "Sin coincidencias" : `${idx + 1}/${total}`;
  }
  if (searchMatchPrevBtn) searchMatchPrevBtn.disabled = total === 0;
  if (searchMatchNextBtn) searchMatchNextBtn.disabled = total === 0;
}

export function resolveMatchSelection() {
  if (state.searchMatches.length === 0) {
    state.currentMatchId = null;
    return -1;
  }
  let idx = state.currentMatchId !== null ? state.searchMatches.findIndex((pokemon) => pokemon.id === state.currentMatchId) : -1;
  if (idx === -1) {
    idx = 0;
    state.currentMatchId = state.searchMatches[0].id;
  }
  return idx;
}

export function flashJumpTarget(cardEl) {
  cardEl.classList.remove("is-jump-target");
  void cardEl.offsetWidth;
  cardEl.classList.add("is-jump-target");
}

export function focusPokemonId(id, { flash = true } = {}) {
  if (!state.gridMuuri) return false;

  const posInFiltered = state.filteredPokemons.findIndex((p) => p.id === id);
  if (posInFiltered === -1) return false;

  let itemById = null;
  let didDiffSync = false;
  if (posInFiltered >= state.renderedCount) {
    const targetCount = Math.min(state.filteredPokemons.length, Math.ceil((posInFiltered + 1) / PAGE_SIZE) * PAGE_SIZE);
    itemById = diffSyncGrid(targetCount, "instant");
    didDiffSync = true;
  }

  let item;
  if (itemById) {
    item = itemById.get(id);
  } else {
    const el = table.querySelector(`.poke-preview[data-id="${id}"]`);
    item = el ? state.gridMuuri.getItem(el) : null;
  }
  if (!item) return false;

  const el = item.getElement();
  const scrollToTarget = () => {
    el.scrollIntoView({ behavior: state.prefersReducedMotion ? "auto" : "smooth", block: "center" });
    if (flash) flashJumpTarget(el);
  };

  if (didDiffSync) {
    // Muuri aplica el layout (incluso con layout:"instant") a través de su
    // ticker interno en el siguiente rAF, no de forma síncrona dentro de
    // sort()/layout(). Si leemos la posición del elemento justo después de
    // diffSyncGrid, todavía tiene las coordenadas previas al reflow (p. ej.
    // 0,0 para una carta recién añadida), así que scrollIntoView no mueve
    // nada visible. Esperamos al evento "layoutEnd" de Muuri antes de leer
    // la posición real y hacer scroll.
    const onLayoutEnd = () => {
      state.gridMuuri.off("layoutEnd", onLayoutEnd);
      scrollToTarget();
    };
    state.gridMuuri.on("layoutEnd", onLayoutEnd);
  } else {
    scrollToTarget();
  }
  return true;
}

export function jumpToMatchIndex(idx, { force = false } = {}) {
  if (idx < 0 || idx >= state.searchMatches.length) {
    state.lastJumpedId = null;
    updateSearchMatchNavUI(true, idx);
    return;
  }

  const pokemon = state.searchMatches[idx];
  state.currentMatchId = pokemon.id;
  updateSearchMatchNavUI(true, idx);

  // No se puede deduplicar solo por id: applyFiltersAndSort llama aquí sin
  // force en cada cambio de filtro/orden en modo Saltar, y aunque la
  // coincidencia resuelta siga siendo el mismo Pokémon, syncGridWithFiltered
  // ya pudo haber reordenado/removido/re-renderizado el grid (su ancla de
  // scroll se desactiva mientras wantsJump es true), moviendo la carta a otra
  // posición o fuera de la ventana renderizada. Hay que reenfocar siempre que
  // esta llamada venga de un recálculo real, así que solo el id no basta como
  // guardia: se vuelve a enfocar en cada invocación.
  state.lastJumpedId = pokemon.id;

  focusPokemonId(pokemon.id);
}

export function cycleMatch(direction) {
  if (state.searchMatches.length === 0) return;
  const idx = state.currentMatchId !== null ? state.searchMatches.findIndex((pokemon) => pokemon.id === state.currentMatchId) : -1;
  const base = idx === -1 ? 0 : idx;
  const nextIdx = (base + direction + state.searchMatches.length) % state.searchMatches.length;
  jumpToMatchIndex(nextIdx, { force: true });
}
