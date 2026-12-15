import Muuri from "muuri";
import { table, scrollSentinel, statusMessage, drawerSummary, PAGE_SIZE, MAX_CONCURRENT_REQUESTS } from "./dom.js";
import { state, pokemonById, loadQueue } from "./state.js";
import { comparePokemonData } from "./filters.js";
import { createCardElement, activateVisibleFullCard, fetchRestDetailsForPokemon } from "./card.js";
import { scheduleBackgroundColorUpdate } from "./background.js";

export function setStatus(message, isVisible = true) {
  if (!statusMessage) return;
  statusMessage.textContent = message;
  statusMessage.hidden = !isVisible;
}

export function updateSummary() {
  if (!drawerSummary) return;
  const total = state.allPokemons.length;
  const matches = state.filteredPokemons.length;
  drawerSummary.textContent =
    `Mostrando ${state.renderedCount} de ${matches} coincidencias (${total} en catálogo · ${state.loadedCount} detalles cargados)`;
}

export function scheduleLayout() {
  if (!state.gridMuuri) return;
  if (state.prefersReducedMotion) {
    state.gridMuuri.layout(true);
    return;
  }
  if (state.layoutFrameId !== null) return;
  state.layoutFrameId = requestAnimationFrame(() => {
    state.layoutFrameId = null;
    if (state.gridMuuri) state.gridMuuri.layout();
  });
}

export function refreshCardLayout(card) {
  if (!state.gridMuuri || !card) return;
  const item = state.gridMuuri.getItem(card);
  if (!item) return;
  state.gridMuuri.refreshItems([item]);
  scheduleLayout();
}

function compareMuuriItems(itemA, itemB) {
  const dataA = itemA.getElement().__pokemon;
  const dataB = itemB.getElement().__pokemon;
  if (!dataA || !dataB) {
    const idA = Number(itemA.getElement().dataset.id);
    const idB = Number(itemB.getElement().dataset.id);
    return idA - idB;
  }
  return comparePokemonData(dataA, dataB);
}

function buildItemByIdMap(items) {
  const itemById = new Map();
  items.forEach((item) => {
    const el = item.getElement();
    const pokemon = el.__pokemon;
    const id = pokemon ? pokemon.id : Number(el.dataset.id);
    itemById.set(id, item);
  });
  return itemById;
}

// itemById es opcional: si el llamador ya recorrió gridMuuri.getItems() (p. ej.
// diffSyncGrid justo después de añadir/quitar tarjetas), puede pasar ese mapa
// id->item para evitar un segundo recorrido completo del grid.
function getOrderedMuuriItems(orderedPokemons, itemById) {
  const map = itemById || buildItemByIdMap(state.gridMuuri.getItems());

  const ordered = [];
  for (const pokemon of orderedPokemons) {
    const item = map.get(pokemon.id);
    if (item) ordered.push(item);
  }

  return ordered.length === map.size ? ordered : null;
}

export function isNearViewport(element) {
  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.bottom >= -300 && rect.top <= window.innerHeight + 300;
}

export function processLoadQueue() {
  while (state.activeRequests < MAX_CONCURRENT_REQUESTS && loadQueue.length > 0) {
    const task = loadQueue.shift();
    if (!task || task.pokemon.loaded) continue;

    if (!task.force && task.card && task.card.isConnected && !isNearViewport(task.card)) {
      state.cardObserver?.observe(task.card);
      continue;
    }

    state.activeRequests += 1;
    fetchRestDetailsForPokemon(task.pokemon, task.card).finally(() => {
      state.activeRequests -= 1;
      processLoadQueue();
    });
  }
}

export function observeVisibleCards(elements) {
  if (!state.cardObserver) {
    state.cardObserver = new IntersectionObserver(
      (entries, observer) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const card = entry.target;
          observer.unobserve(card);

          const pokemon = pokemonById.get(Number(card.dataset.id));
          if (!pokemon) continue;

          if (pokemon.loaded) {
            activateVisibleFullCard(card);
          } else {
            loadQueue.push({ pokemon, card, force: false });
          }
        }
        if (!state.isFullIndex) {
          processLoadQueue();
        }
      },
      { rootMargin: "300px 0px", threshold: 0.01 }
    );
  }

  elements.forEach((card) => state.cardObserver.observe(card));
}

export function cleanupMountedCards() {
  if (!state.gridMuuri) return;
  const items = state.gridMuuri.getItems();
  if (items.length === 0) return;

  items.forEach((item) => {
    const el = item.getElement();
    state.cardObserver?.unobserve(el);
    const tilt = el.querySelector(".poke-card")?.vanillaTilt;
    if (tilt) {
      tilt.destroy();
    }
  });

  state.gridMuuri.remove(items, { removeElements: true });
  state.renderedIds = new Set();
  state.renderedCount = 0;
}

export function renderNextBatch() {
  if (!state.gridMuuri || state.renderedCount >= state.filteredPokemons.length) return;

  const nextSlice = state.filteredPokemons.slice(state.renderedCount, state.renderedCount + PAGE_SIZE);
  const newElements = nextSlice.map((pokemon) => {
    state.renderedIds.add(pokemon.id);
    return createCardElement(pokemon);
  });

  state.renderedCount += newElements.length;
  state.gridMuuri.add(newElements, { layout: false });
  state.gridMuuri.layout(true);

  observeVisibleCards(newElements);
  updateSummary();
  updateSentinelVisibility();
}

export function updateSentinelVisibility() {
  if (!scrollSentinel) return;
  scrollSentinel.hidden = state.renderedCount >= state.filteredPokemons.length;
}

function hasSameRenderedSet(list) {
  if (list.length !== state.renderedIds.size) return false;
  return list.every((pokemon) => state.renderedIds.has(pokemon.id));
}

export function captureScrollAnchor() {
  if (!state.gridMuuri) return null;

  let anchor = null;
  let anchorTop = Infinity;

  // gridMuuri.getItems() NO garantiza orden visual de arriba hacia abajo: el packer
  // de Muuri coloca cada carta en la columna con menos altura acumulada, así que el
  // item i+1 puede quedar más arriba que el item i si cayó en una columna más corta
  // (layout tipo masonry con 1-3 columnas y alturas variables). Por eso hay que
  // recorrer todas las cartas y no se puede cortar en la primera que cae fuera del
  // viewport.
  const items = state.gridMuuri.getItems();
  for (const item of items) {
    const el = item.getElement();
    const pokemon = el.__pokemon;
    if (!pokemon) continue;

    const rect = el.getBoundingClientRect();
    if (rect.bottom <= 0) continue; // ya quedó completamente por encima del viewport
    if (rect.top > window.innerHeight) continue; // esta carta está por debajo del viewport

    if (rect.top < anchorTop) {
      anchorTop = rect.top;
      anchor = { id: pokemon.id, viewportTop: rect.top };
    }
  }

  return anchor;
}

// itemById es opcional (ver getOrderedMuuriItems): si el llamador ya tiene el
// mapa id->item a mano, evita otro recorrido completo de gridMuuri.getItems().
function restoreScrollAnchor(anchor, itemById) {
  if (!anchor || !state.gridMuuri) return;

  const map = itemById || buildItemByIdMap(state.gridMuuri.getItems());
  const item = map.get(anchor.id);
  if (!item) return;

  const el = item.getElement();
  const delta = el.getBoundingClientRect().top - anchor.viewportTop;
  if (delta !== 0) window.scrollBy(0, delta);
}

export function syncGridWithFiltered(anchor = null) {
  if (!state.gridMuuri) return;

  if (state.filteredPokemons.length === 0) {
    state.lastAnchorStillPresent = false;
    cleanupMountedCards();
    updateSummary();
    updateSentinelVisibility();
    setStatus("No se encontraron Pokémon con los filtros aplicados.", true);
    return;
  }

  setStatus("", false);

  const anchorIndex = anchor ? state.filteredPokemons.findIndex((pokemon) => pokemon.id === anchor.id) : -1;
  const hasAnchor = anchorIndex !== -1;
  state.lastAnchorStillPresent = hasAnchor;
  const layoutMode = hasAnchor ? "instant" : state.prefersReducedMotion ? "instant" : true;

  if (state.filteredPokemons.length <= PAGE_SIZE && hasSameRenderedSet(state.filteredPokemons)) {
    const itemById = buildItemByIdMap(state.gridMuuri.getItems());
    const orderedItems = getOrderedMuuriItems(state.filteredPokemons, itemById);
    state.gridMuuri.sort(orderedItems || compareMuuriItems, { layout: layoutMode });
    updateSummary();
    updateSentinelVisibility();
    if (hasAnchor) restoreScrollAnchor(anchor, itemById);
    return;
  }

  const targetCount = hasAnchor
    ? Math.min(state.filteredPokemons.length, Math.ceil((anchorIndex + 1) / PAGE_SIZE) * PAGE_SIZE)
    : PAGE_SIZE;

  const itemById = diffSyncGrid(targetCount, layoutMode);
  if (hasAnchor) restoreScrollAnchor(anchor, itemById);
}

export function diffSyncGrid(targetCount = PAGE_SIZE, layoutMode = state.prefersReducedMotion ? "instant" : true) {
  if (!state.gridMuuri) return;

  const targetSlice = state.filteredPokemons.slice(0, targetCount);
  const targetIds = new Set(targetSlice.map((pokemon) => pokemon.id));

  const items = state.gridMuuri.getItems();
  const itemsToRemove = [];
  items.forEach((item) => {
    const el = item.getElement();
    const pokemon = el.__pokemon;
    const id = pokemon ? pokemon.id : Number(el.dataset.id);
    if (!targetIds.has(id)) {
      itemsToRemove.push(item);
    }
  });

  if (itemsToRemove.length > 0) {
    itemsToRemove.forEach((item) => {
      const el = item.getElement();
      state.cardObserver?.unobserve(el);
      const tilt = el.querySelector(".poke-card")?.vanillaTilt;
      if (tilt) {
        tilt.destroy();
      }
      const pokemon = el.__pokemon;
      const id = pokemon ? pokemon.id : Number(el.dataset.id);
      state.renderedIds.delete(id);
    });
    state.gridMuuri.remove(itemsToRemove, { removeElements: true, layout: false });
  }

  const newPokemons = targetSlice.filter((pokemon) => !state.renderedIds.has(pokemon.id));
  if (newPokemons.length > 0) {
    const newElements = newPokemons.map((pokemon) => {
      state.renderedIds.add(pokemon.id);
      return createCardElement(pokemon);
    });
    state.gridMuuri.add(newElements, { layout: false });
    observeVisibleCards(newElements);
  }

  state.renderedCount = targetSlice.length;

  const itemById = buildItemByIdMap(state.gridMuuri.getItems());
  const orderedItems = getOrderedMuuriItems(targetSlice, itemById);
  state.gridMuuri.sort(orderedItems || compareMuuriItems, { layout: layoutMode });
  updateSummary();
  updateSentinelVisibility();
  return itemById;
}

export function setupSentinelObserver() {
  if (!scrollSentinel) return;

  state.sentinelObserver = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        renderNextBatch();
      }
    },
    { rootMargin: "450px 0px" }
  );

  state.sentinelObserver.observe(scrollSentinel);
}

export function initializeMuuri() {
  state.gridMuuri = new Muuri(table, {
    items: ".poke-preview",
    layoutOnInit: false,
    layoutDuration: state.prefersReducedMotion ? 0 : 350,
    layoutEasing: "cubic-bezier(0.22, 1, 0.36, 1)",
    showDuration: state.prefersReducedMotion ? 0 : 250,
    hideDuration: state.prefersReducedMotion ? 0 : 250
  });
  state.gridMuuri.on("layoutEnd", scheduleBackgroundColorUpdate);
}
