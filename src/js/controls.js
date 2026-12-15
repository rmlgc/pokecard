import {
  searchInput,
  searchModeToggle,
  searchMatchPrevBtn,
  searchMatchNextBtn,
  defaultFilterSelect,
  rarityFilterSelect,
  expMinInput,
  expMaxInput,
  heightMinInput,
  heightMaxInput,
  weightMinInput,
  weightMaxInput,
  STAT_RANGE_GROUPS,
  typeMatchToggle,
  sortButtons,
  showDetailBtn,
  openDrawerBtn,
  closeDrawerBtn,
  drawerBackdrop,
  filterDrawer,
  loadMoreBtn,
  clearFiltersBtn,
  reducedMotionQuery,
  forceTiltBtn,
  TILT_OVERRIDE_KEY,
  filterNavEl,
  table,
  SEARCH_DEBOUNCE_MS
} from "./dom.js";
import { state, selectedTypes } from "./state.js";
import { applyFiltersAndSort, resetAllFilters, enqueueBatchLoad } from "./filters.js";
import { recordPresetIfQualifies } from "./presets.js";
import { cycleMatch } from "./search.js";
import { syncUrlWithState } from "./url.js";
import { scheduleBackgroundColorUpdateInstant } from "./background.js";
import { setDrawerOpen } from "./drawer.js";
import { syncTiltForCard } from "./card.js";
import { setupSlotsDrawer } from "./marks.js";
import { setupMarkWheelAndLongPress } from "./wheel.js";
import { setupTeamDock } from "./team.js";

function applySort(sortKey) {
  if (state.currentSort.key === sortKey) {
    state.currentSort.descending = !state.currentSort.descending;
  } else {
    state.currentSort = { key: sortKey, descending: false };
  }

  sortButtons.forEach((btn) => {
    const isActive = btn.dataset.sort === state.currentSort.key;
    btn.classList.toggle("is-active", isActive);
    btn.setAttribute("aria-pressed", String(isActive));
    btn.dataset.dir = isActive ? (state.currentSort.descending ? "desc" : "asc") : "";
  });

  applyFiltersAndSort();
}

export function setupNavHeightObserver() {
  if (!filterNavEl) return;
  const updateHeight = () => {
    document.documentElement.style.setProperty("--filter-nav-height", `${filterNavEl.offsetHeight}px`);
  };
  updateHeight();
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(updateHeight).observe(filterNavEl);
  } else {
    window.addEventListener("resize", updateHeight);
  }
}

export function setupControls() {
  let debounceTimer = null;

  const scheduleFilter = () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      applyFiltersAndSort();
    }, SEARCH_DEBOUNCE_MS);
  };

  // En modo Saltar, Enter/Anterior/Siguiente operan sobre searchMatches, que
  // solo se recalcula cuando el debounce de scheduleFilter dispara. Si el
  // usuario pulsa Enter (o los botones) dentro de esa ventana de 120ms tras
  // escribir, hay que forzar el refresco ya mismo para no ciclar sobre
  // coincidencias de la query anterior.
  const flushPendingFilter = () => {
    if (debounceTimer === null) return;
    clearTimeout(debounceTimer);
    debounceTimer = null;
    applyFiltersAndSort();
  };

  searchInput?.addEventListener("input", scheduleFilter);
  searchInput?.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || state.searchMode !== "jump") return;
    event.preventDefault();
    flushPendingFilter();
    cycleMatch(event.shiftKey ? -1 : 1);
  });
  defaultFilterSelect?.addEventListener("change", applyFiltersAndSort);
  rarityFilterSelect?.addEventListener("change", applyFiltersAndSort);

  searchModeToggle?.querySelectorAll(".search-mode-btn").forEach((button) => {
    button.addEventListener("click", () => {
      const mode = button.dataset.mode;
      if (!mode || mode === state.searchMode) return;
      state.searchMode = mode;
      state.currentMatchId = null;
      state.lastJumpedId = null;
      searchModeToggle.querySelectorAll(".search-mode-btn").forEach((btn) => {
        const isActive = btn.dataset.mode === state.searchMode;
        btn.classList.toggle("is-active", isActive);
        btn.setAttribute("aria-pressed", String(isActive));
      });
      applyFiltersAndSort();
    });
  });

  searchMatchPrevBtn?.addEventListener("click", () => {
    flushPendingFilter();
    cycleMatch(-1);
  });
  searchMatchNextBtn?.addEventListener("click", () => {
    flushPendingFilter();
    cycleMatch(1);
  });

  [expMinInput, expMaxInput, heightMinInput, heightMaxInput, weightMinInput, weightMaxInput].forEach((input) => {
    input?.addEventListener("input", scheduleFilter);
    input?.addEventListener("change", recordPresetIfQualifies);
  });

  STAT_RANGE_GROUPS.forEach(({ minInput, maxInput }) => {
    minInput?.addEventListener("input", scheduleFilter);
    maxInput?.addEventListener("input", scheduleFilter);
  });

  typeMatchToggle?.querySelectorAll(".type-match-btn").forEach((button) => {
    button.addEventListener("click", () => {
      const mode = button.dataset.mode;
      if (!mode || mode === state.typeMatchMode) return;
      state.typeMatchMode = mode;
      typeMatchToggle.querySelectorAll(".type-match-btn").forEach((btn) => {
        const isActive = btn.dataset.mode === state.typeMatchMode;
        btn.classList.toggle("is-active", isActive);
        btn.setAttribute("aria-pressed", String(isActive));
      });
      if (selectedTypes.size > 0) applyFiltersAndSort();
    });
  });

  sortButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const sortKey = button.dataset.sort;
      if (sortKey) applySort(sortKey);
    });
  });

  showDetailBtn?.addEventListener("click", () => {
    const isShowing = table.classList.toggle("show-details");
    showDetailBtn.setAttribute("aria-pressed", String(isShowing));
    showDetailBtn.classList.toggle("is-active", isShowing);
    showDetailBtn.textContent = isShowing ? "Ocultar detalles" : "Mostrar detalles";
  });

  openDrawerBtn?.addEventListener("click", () => {
    const isOpen = filterDrawer?.classList.contains("is-open");
    setDrawerOpen(!isOpen);
  });

  closeDrawerBtn?.addEventListener("click", () => setDrawerOpen(false));
  drawerBackdrop?.addEventListener("click", () => setDrawerOpen(false));

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && filterDrawer?.classList.contains("is-open")) {
      setDrawerOpen(false);
    }
  });

  loadMoreBtn?.addEventListener("click", enqueueBatchLoad);
  clearFiltersBtn?.addEventListener("click", resetAllFilters);

  reducedMotionQuery.addEventListener("change", (event) => {
    state.prefersReducedMotion = event.matches;
    forceTiltBtn.hidden = !state.prefersReducedMotion;
    document.querySelectorAll(".poke-preview[data-tilt-activated='true'] .poke-card").forEach(syncTiltForCard);
  });

  forceTiltBtn.hidden = !state.prefersReducedMotion;
  forceTiltBtn.setAttribute("aria-pressed", state.forceTiltOverride ? "true" : "false");
  forceTiltBtn.classList.toggle("is-active", state.forceTiltOverride);
  forceTiltBtn.addEventListener("click", () => {
    state.forceTiltOverride = !state.forceTiltOverride;
    try {
      localStorage.setItem(TILT_OVERRIDE_KEY, String(state.forceTiltOverride));
    } catch {
      // sin localStorage, el interruptor sigue funcionando en memoria para esta sesión
    }
    forceTiltBtn.setAttribute("aria-pressed", state.forceTiltOverride ? "true" : "false");
    forceTiltBtn.classList.toggle("is-active", state.forceTiltOverride);
    document.querySelectorAll(".poke-preview[data-tilt-activated='true'] .poke-card").forEach(syncTiltForCard);
  });

  let urlScrollSyncTimer = null;
  window.addEventListener(
    "scroll",
    () => {
      clearTimeout(urlScrollSyncTimer);
      urlScrollSyncTimer = setTimeout(() => syncUrlWithState(true), 400);
      scheduleBackgroundColorUpdateInstant();
    },
    { passive: true }
  );
  window.addEventListener("resize", scheduleBackgroundColorUpdateInstant);

  setupSlotsDrawer();
  setupMarkWheelAndLongPress();
  setupTeamDock();
  setupNavHeightObserver();
}
