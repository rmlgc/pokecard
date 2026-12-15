import { table, drawerNote, fullIndexOnlySections, loadMoreBtn, searchInput, PAGE_SIZE } from "./dom.js";
import { state, pokemonById } from "./state.js";
import { getFullIndexViaGraphQL, getAllPokemonsViaRest } from "./api.js";
import { renderTypeChips, renderGenerationChips, renderColorChips, loadTypeFiltersFromRest, applyFiltersAndSort } from "./filters.js";
import { initializeMuuri, setupSentinelObserver, setStatus } from "./grid.js";
import { setupControls } from "./controls.js";
import { loadLearnedPresets, renderRangePresets } from "./presets.js";
import { loadMarksState, rebuildActiveMarkSets } from "./marks.js";
import { renderTeamDock, renderTeamSynergy } from "./team.js";
import { applyStateFromUrl, syncUrlWithState } from "./url.js";
import { focusPokemonId } from "./search.js";

export async function initializeTable() {
  if (!table) return;

  state.marksState = loadMarksState();
  rebuildActiveMarkSets();

  setStatus("Cargando catálogo completo de Pokémon...", true);
  initializeMuuri();
  setupControls();
  setupSentinelObserver();
  state.learnedPresets = loadLearnedPresets();
  renderRangePresets();

  try {
    state.allPokemons = await getFullIndexViaGraphQL();
    state.isFullIndex = true;
    state.loadedCount = state.allPokemons.length;

    const uniqueTypes = Array.from(
      new Set(state.allPokemons.flatMap((pokemon) => pokemon.types))
    ).sort((a, b) => a.localeCompare(b));
    renderTypeChips(uniqueTypes.map((name) => ({ name })));
    renderGenerationChips(state.allPokemons);
    renderColorChips(state.allPokemons);

    if (drawerNote) {
      drawerNote.textContent =
        `Índice completo (${state.allPokemons.length} Pokémon): filtrado en memoria y renderizado progresivo de ${PAGE_SIZE} cartas.`;
    }
    if (loadMoreBtn) loadMoreBtn.hidden = true;
  } catch (graphqlError) {
    console.warn("Falló la carga vía GraphQL; usando API REST de respaldo:", graphqlError);
    state.isFullIndex = false;

    try {
      const [, restPokemons] = await Promise.all([loadTypeFiltersFromRest(), getAllPokemonsViaRest()]);
      state.allPokemons = restPokemons;
      state.loadedCount = 0;

      if (drawerNote) {
        drawerNote.textContent =
          "Modo REST de respaldo: los filtros numéricos y forma base aplican sobre las cartas cargadas.";
      }
      if (loadMoreBtn) loadMoreBtn.hidden = false;
    } catch (restError) {
      setStatus("No se pudo cargar la lista de Pokémon. Inténtalo de nuevo más tarde.", true);
      console.error("Error al inicializar la tabla:", restError);
      return;
    }
  }

  // Rareza, generación/región, color y estadísticas base solo existen en el
  // índice completo (GraphQL); en modo REST de respaldo quedan ocultas en
  // vez de mostrar filtros que siempre devolverían 0 resultados.
  fullIndexOnlySections.forEach((section) => {
    section.hidden = !state.isFullIndex;
  });

  pokemonById.clear();
  state.allPokemons.forEach((pokemon) => {
    pokemonById.set(pokemon.id, pokemon);
  });

  renderTeamDock();
  renderTeamSynergy();

  const urlTargetId = await applyStateFromUrl();
  const wantsUrlJumpFocus = state.searchMode === "jump" && Boolean((searchInput?.value || "").trim());
  if (urlTargetId !== null && wantsUrlJumpFocus) {
    state.currentMatchId = urlTargetId;
  }

  applyFiltersAndSort();

  // En modo "jump" con texto activo, applyFiltersAndSort ya resolvió y enfocó la
  // coincidencia real (resolveMatchSelection/jumpToMatchIndex), que puede no coincidir
  // con urlTargetId si éste ya no es una coincidencia válida para el texto actual.
  // Forzar aquí un segundo foco sobre urlTargetId dejaría el contador de coincidencias
  // y la carta resaltada apuntando a Pokémon distintos, así que solo se usa el ancla
  // "poke" directamente cuando no estamos resolviendo contra searchMatches.
  let focusedUrlTarget = false;
  if (urlTargetId !== null && !wantsUrlJumpFocus) {
    focusedUrlTarget = focusPokemonId(urlTargetId);
  }

  state.urlSyncEnabled = true;
  // focusPokemonId() arriba usa scrollIntoView({behavior: "smooth"}), que es
  // asíncrono: si dejamos que syncUrlWithState recapture el ancla vía
  // captureScrollAnchor() aquí mismo, todavía veríamos la posición previa al
  // scroll y sobrescribiríamos "poke" con el id equivocado hasta que el
  // listener de scroll debounced (400ms) lo corrija. Como ya sabemos cuál es
  // el objetivo real (urlTargetId), lo pasamos directo para evitar esa carrera.
  // Si focusPokemonId no logró enfocarlo (p. ej. otros filtros de la URL lo
  // excluyen de filteredPokemons), no reescribimos "poke" con ese id: dejamos
  // que resolveShareTargetId capture el ancla real vía captureScrollAnchor.
  const initialShareTargetId =
    urlTargetId !== null && !wantsUrlJumpFocus && focusedUrlTarget ? urlTargetId : undefined;
  syncUrlWithState(true, initialShareTargetId);
}
