import { filterDrawer, drawerBackdrop, openDrawerBtn, closeDrawerBtn } from "./dom.js";
import { state } from "./state.js";
import { pokemonMatchesTypeFilter, pokemonMatchesColorFilter, pokemonMatchesGenerationFilter, refreshDrawerVisuals } from "./filters.js";

export function setDrawerOpen(isOpen) {
  if (!filterDrawer || !drawerBackdrop || !openDrawerBtn) return;

  filterDrawer.classList.toggle("is-open", isOpen);
  filterDrawer.setAttribute("aria-hidden", String(!isOpen));
  openDrawerBtn.setAttribute("aria-expanded", String(isOpen));
  drawerBackdrop.hidden = !isOpen;
  document.body.classList.toggle("drawer-open", isOpen);

  if (isOpen) {
    if (state.lastFilterState) {
      if (state.nonGenerationColorMatchesStale && state.lastTextMatches) {
        const nonGenerationMatchesBuilder = [];
        const nonColorMatchesBuilder = [];
        for (const pokemon of state.lastTextMatches) {
          const matchesType = pokemonMatchesTypeFilter(pokemon);
          if (matchesType && pokemonMatchesColorFilter(pokemon)) nonGenerationMatchesBuilder.push(pokemon);
          if (matchesType && pokemonMatchesGenerationFilter(pokemon)) nonColorMatchesBuilder.push(pokemon);
        }
        state.lastNonGenerationMatches = nonGenerationMatchesBuilder;
        state.lastNonColorMatches = nonColorMatchesBuilder;
        state.nonGenerationColorMatchesStale = false;
      }
      refreshDrawerVisuals(state.lastFilterState, state.lastNonTypeMatches, state.lastNonGenerationMatches, state.lastNonColorMatches);
    }
    closeDrawerBtn?.focus();
  } else {
    openDrawerBtn.focus();
  }
}
