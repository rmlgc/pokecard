import { reducedMotionQuery, TILT_OVERRIDE_KEY } from "./dom.js";

// Estado mutable compartido entre módulos. Se centraliza en un único objeto
// exportado (en vez de exportar cada `let` por separado) porque reasignar un
// binding `let` importado desde otro módulo NO actualiza el módulo de origen
// en JS: solo mutar propiedades de un objeto compartido sí se propaga
// correctamente a todos los módulos que lo importan.
export const state = {
  marksState: null,
  activeLikedSet: new Set(),
  activeHaveSet: new Set(),
  currentWheelPokemonId: null,
  wheelReturnFocusEl: null,
  longPressState: null,
  typeEffectivenessChart: null,

  allPokemons: [],
  filteredPokemons: [],
  renderedIds: new Set(),
  renderedCount: 0,

  gridMuuri: null,
  cardObserver: null,
  sentinelObserver: null,
  activeRequests: 0,
  layoutFrameId: null,
  filterRefreshTimer: null,
  loadedCount: 0,
  isFullIndex: false,
  prefersReducedMotion: reducedMotionQuery.matches,
  forceTiltOverride: false,
  currentSort: { key: "id", descending: false },
  typeMatchMode: "and",
  learnedPresets: [],
  lastFilterState: null,
  lastNonTypeMatches: null,
  lastNonGenerationMatches: null,
  lastNonColorMatches: null,
  lastTextMatches: null,
  nonGenerationColorMatchesStale: false,
  searchMode: "filter",
  searchMatches: [],
  currentMatchId: null,
  lastJumpedId: null,
  urlSyncEnabled: false,

  activeBgLayerIndex: 0,
  bgUpdateFrameId: null,

  lastAnchorStillPresent: false
};

try {
  state.forceTiltOverride = localStorage.getItem(TILT_OVERRIDE_KEY) === "true";
} catch {
  // sin localStorage, el interruptor simplemente empieza desactivado
}

export const pokemonCache = new Map();
export const pokemonById = new Map();
export const typeMembersCache = new Map();
export const selectedTypes = new Set();
export const selectedGenerations = new Set();
export const selectedColors = new Set();
export const loadQueue = [];

export const typeChipElements = new Map();
export const typeChipCountElements = new Map();
export const generationChipElements = new Map();
export const generationChipCountElements = new Map();
export const colorChipElements = new Map();
export const colorChipCountElements = new Map();
export const presetChipElements = new Map();
