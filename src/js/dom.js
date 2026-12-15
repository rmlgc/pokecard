export const POKEAPI_URL = "https://pokeapi.co/api/v2/pokemon/";
export const TYPE_API_URL = "https://pokeapi.co/api/v2/type/?limit=30";
export const GRAPHQL_URL = "https://graphql.pokeapi.co/v1beta2";
export const SPRITE_BASE_URL = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/";
export const CACHE_KEY = "pokecard_index_v3";
export const CACHE_TUPLE_LENGTH = 13;
export const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
export const MAX_CONCURRENT_REQUESTS = 6;
export const SEARCH_DEBOUNCE_MS = 120;
export const PAGE_SIZE = 36;
export const BATCH_LOAD_SIZE = 40;

export const table = document.getElementById("table");
export const scrollSentinel = document.getElementById("scroll-sentinel");
export const searchInput = document.getElementById("search-input");
export const searchModeToggle = document.getElementById("search-mode-toggle");
export const searchMatchNav = document.getElementById("search-match-nav");
export const searchMatchPrevBtn = document.getElementById("search-match-prev");
export const searchMatchNextBtn = document.getElementById("search-match-next");
export const searchMatchCounter = document.getElementById("search-match-counter");
export const statusMessage = document.getElementById("status-message");
export const showDetailBtn = document.getElementById("show-detail-btn");
export const openDrawerBtn = document.getElementById("open-drawer-btn");
export const closeDrawerBtn = document.getElementById("close-drawer-btn");
export const filterDrawer = document.getElementById("filter-drawer");
export const drawerBackdrop = document.getElementById("drawer-backdrop");
export const drawerSummary = document.getElementById("drawer-summary");
export const drawerNote = document.getElementById("drawer-note");
export const activeFiltersBadge = document.getElementById("active-filters-badge");
export const typeFiltersContainer = document.getElementById("type-filters");
export const typeLoadingHint = document.getElementById("type-loading-hint");
export const typeMatchToggle = document.getElementById("type-match-toggle");
export const defaultFilterSelect = document.getElementById("default-filter");
export const rarityFilterSelect = document.getElementById("rarity-filter");
export const generationFiltersContainer = document.getElementById("generation-filters");
export const colorFiltersContainer = document.getElementById("color-filters");
export const fullIndexOnlySections = document.querySelectorAll(".full-index-only");
export const expMinInput = document.getElementById("exp-min");
export const expMaxInput = document.getElementById("exp-max");
export const heightMinInput = document.getElementById("height-min");
export const heightMaxInput = document.getElementById("height-max");
export const weightMinInput = document.getElementById("weight-min");
export const weightMaxInput = document.getElementById("weight-max");
export const expRangeWarning = document.getElementById("exp-range-warning");
export const heightRangeWarning = document.getElementById("height-range-warning");
export const weightRangeWarning = document.getElementById("weight-range-warning");
export const rangePresetsContainer = document.getElementById("range-presets");

export const STAT_DEFS = [
  { key: "hp", minKey: "hpMin", maxKey: "hpMax" },
  { key: "atk", minKey: "atkMin", maxKey: "atkMax" },
  { key: "def", minKey: "defMin", maxKey: "defMax" },
  { key: "spa", minKey: "spaMin", maxKey: "spaMax" },
  { key: "spd", minKey: "spdMin", maxKey: "spdMax" },
  { key: "spe", minKey: "speMin", maxKey: "speMax" }
];

export const STAT_RANGE_GROUPS = STAT_DEFS.map(({ key, minKey, maxKey }) => ({
  minInput: document.getElementById(`stat-${key}-min`),
  maxInput: document.getElementById(`stat-${key}-max`),
  warning: document.getElementById(`stat-${key}-range-warning`),
  minKey,
  maxKey
}));
export const loadMoreBtn = document.getElementById("load-more-btn");
export const clearFiltersBtn = document.getElementById("clear-filters-btn");
export const sortButtons = document.querySelectorAll(".sort-btn");

export const PRESET_HISTORY_KEY = "pokecard_range_presets_v1";
export const MAX_LEARNED_PRESETS = 4;
export const MIN_PRESET_RESULTS = 10;

export const RANGE_FIELD_KEYS = ["expMin", "expMax", "heightMin", "heightMax", "weightMin", "weightMax"];

export const RANGE_GROUPS = [
  { minInput: heightMinInput, maxInput: heightMaxInput, warning: heightRangeWarning, minKey: "heightMin", maxKey: "heightMax" },
  { minInput: weightMinInput, maxInput: weightMaxInput, warning: weightRangeWarning, minKey: "weightMin", maxKey: "weightMax" },
  { minInput: expMinInput, maxInput: expMaxInput, warning: expRangeWarning, minKey: "expMin", maxKey: "expMax" }
];

export const ALL_RANGE_GROUPS = [...RANGE_GROUPS, ...STAT_RANGE_GROUPS];

export const MARKS_STORAGE_KEY = "pokecard_marks_v1";
export const TEAM_SIZE = 6;
export const MARK_SEGMENTS = [
  { key: "liked", icon: "♥", label: "Me gusta" },
  { key: "have", icon: "✓", label: "Lo tengo" }
];
export const TEAM_SEGMENT = { key: "team", icon: "⭐", label: "Equipo" };
export const WHEEL_INNER_SEGMENTS = [...MARK_SEGMENTS, TEAM_SEGMENT];
export const LONG_PRESS_MS = 480;
export const LONG_PRESS_MOVE_THRESHOLD = 10;
export const TYPE_EFFECTIVENESS_CACHE_KEY = "pokecard_typefx_v1";

export const filterNavEl = document.getElementById("filter-nav");
export const openSlotsBtn = document.getElementById("open-slots-btn");
export const closeSlotsBtn = document.getElementById("close-slots-btn");
export const slotsDrawer = document.getElementById("slots-drawer");
export const slotsDrawerBackdrop = document.getElementById("slots-drawer-backdrop");
export const slotsListContainer = document.getElementById("slots-list");
export const createSlotBtn = document.getElementById("create-slot-btn");
export const markWheel = document.getElementById("mark-wheel");
export const markWheelBackdrop = document.getElementById("mark-wheel-backdrop");
export const markWheelCloseBtn = document.getElementById("mark-wheel-close");
export const teamDock = document.getElementById("team-dock");
export const teamDockHandle = document.getElementById("team-dock-handle");
export const teamDockCount = document.getElementById("team-dock-count");
export const teamDockSlotsContainer = document.getElementById("team-dock-slots");
export const teamSynergyContainer = document.getElementById("team-synergy");

export const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

export const TILT_OVERRIDE_KEY = "pokecard_force_tilt_v1";
export const forceTiltBtn = document.getElementById("force-tilt-btn");
