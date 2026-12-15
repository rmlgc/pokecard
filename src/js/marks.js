import {
  table,
  MARKS_STORAGE_KEY,
  TEAM_SIZE,
  WHEEL_INNER_SEGMENTS,
  openSlotsBtn,
  closeSlotsBtn,
  slotsDrawer,
  slotsDrawerBackdrop,
  slotsListContainer,
  createSlotBtn
} from "./dom.js";
import { state } from "./state.js";
import { isInActiveTeam, renderTeamDock, renderTeamSynergy } from "./team.js";
import { updateMarkWheelSegmentVisual } from "./wheel.js";

export function emptyTeam() {
  return new Array(TEAM_SIZE).fill(null);
}

function defaultMarksState() {
  return {
    activeSlotId: "default",
    slots: [{ id: "default", name: "Partida 1", liked: [], have: [], team: emptyTeam() }]
  };
}

export function loadMarksState() {
  try {
    const raw = localStorage.getItem(MARKS_STORAGE_KEY);
    if (!raw) return defaultMarksState();
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      !Array.isArray(parsed.slots) ||
      parsed.slots.length === 0 ||
      !parsed.slots.every((slot) => slot && typeof slot.id === "string" && Array.isArray(slot.liked) && Array.isArray(slot.have))
    ) {
      return defaultMarksState();
    }
    parsed.slots.forEach((slot) => {
      if (!Array.isArray(slot.team) || slot.team.length !== TEAM_SIZE) {
        slot.team = emptyTeam();
      }
    });
    if (!parsed.slots.some((slot) => slot.id === parsed.activeSlotId)) {
      parsed.activeSlotId = parsed.slots[0].id;
    }
    return parsed;
  } catch {
    return defaultMarksState();
  }
}

export function saveMarksState() {
  try {
    localStorage.setItem(MARKS_STORAGE_KEY, JSON.stringify(state.marksState));
  } catch {
    // localStorage puede no estar disponible (modo privado, cuota llena); los marcados siguen
    // funcionando en memoria para esta sesión.
  }
}

export function getActiveSlot() {
  return state.marksState.slots.find((slot) => slot.id === state.marksState.activeSlotId) || state.marksState.slots[0];
}

export function rebuildActiveMarkSets() {
  const slot = getActiveSlot();
  state.activeLikedSet = new Set(slot.liked);
  state.activeHaveSet = new Set(slot.have);
}

export function isMarked(id, key) {
  if (key === "team") return isInActiveTeam(id);
  return key === "liked" ? state.activeLikedSet.has(id) : state.activeHaveSet.has(id);
}

export function toggleMark(id, key) {
  const slot = getActiveSlot();
  const list = slot[key];
  const idx = list.indexOf(id);
  if (idx === -1) {
    list.push(id);
  } else {
    list.splice(idx, 1);
  }
  saveMarksState();
  rebuildActiveMarkSets();
  updateCardMarkBadgesById(id);
  updateMarkWheelSegmentVisual(key);
}

export function updateCardMarkBadgesById(id) {
  const el = table.querySelector(`.poke-preview[data-id="${id}"] .card-mark-badges`);
  if (el) updateMarkBadgesEl(el, id);
}

export function updateMarkBadgesEl(badgesEl, id) {
  badgesEl.querySelectorAll(".mark-badge[data-mark]").forEach((el) => {
    el.hidden = !isMarked(id, el.dataset.mark);
  });
}

export function buildMarkBadges(id) {
  const container = document.createElement("div");
  container.className = "card-mark-badges";

  const dragHint = document.createElement("span");
  dragHint.className = "mark-badge drag-hint-badge";
  dragHint.textContent = "⠿";
  dragHint.title = "Arrastra la carta hasta un hueco del equipo";
  dragHint.setAttribute("aria-hidden", "true");
  container.appendChild(dragHint);

  WHEEL_INNER_SEGMENTS.forEach(({ key, icon }) => {
    const badge = document.createElement("span");
    badge.className = `mark-badge mark-badge-${key}`;
    badge.dataset.mark = key;
    badge.textContent = icon;
    badge.hidden = !isMarked(id, key);
    container.appendChild(badge);
  });
  return container;
}

export function refreshAllRenderedCardMarks() {
  table.querySelectorAll(".poke-preview").forEach((preview) => {
    const id = Number(preview.dataset.id);
    const badgesEl = preview.querySelector(".card-mark-badges");
    if (badgesEl) updateMarkBadgesEl(badgesEl, id);
    preview.classList.toggle("is-in-team", isInActiveTeam(id));
  });
}

function slotMarkCounts(slot) {
  const teamCount = slot.team.filter((id) => id !== null).length;
  return `${slot.liked.length} me gusta · ${slot.have.length} los tengo · equipo ${teamCount}/${TEAM_SIZE}`;
}

export function renderSlotsList() {
  slotsListContainer.replaceChildren();
  state.marksState.slots.forEach((slot) => {
    const row = document.createElement("div");
    row.className = "slot-row";
    if (slot.id === state.marksState.activeSlotId) row.classList.add("is-active");

    const main = document.createElement("button");
    main.type = "button";
    main.className = "slot-row-main";
    main.setAttribute("aria-label", `Usar la partida ${slot.name}`);
    const nameEl = document.createElement("span");
    nameEl.className = "slot-row-name";
    nameEl.textContent = slot.name;
    const metaEl = document.createElement("span");
    metaEl.className = "slot-row-meta";
    metaEl.textContent = slot.id === state.marksState.activeSlotId ? `Activa · ${slotMarkCounts(slot)}` : slotMarkCounts(slot);
    main.append(nameEl, metaEl);
    main.addEventListener("click", () => switchActiveSlot(slot.id));

    const actions = document.createElement("div");
    actions.className = "slot-row-actions";

    const renameBtn = document.createElement("button");
    renameBtn.type = "button";
    renameBtn.textContent = "Renombrar";
    renameBtn.addEventListener("click", () => renameSlot(slot.id));
    actions.appendChild(renameBtn);

    if (state.marksState.slots.length > 1) {
      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.textContent = "Eliminar";
      deleteBtn.addEventListener("click", () => deleteSlot(slot.id));
      actions.appendChild(deleteBtn);
    }

    row.append(main, actions);
    slotsListContainer.appendChild(row);
  });
}

export function switchActiveSlot(id) {
  if (id === state.marksState.activeSlotId) {
    setSlotsDrawerOpen(false);
    return;
  }
  state.marksState.activeSlotId = id;
  saveMarksState();
  rebuildActiveMarkSets();
  refreshAllRenderedCardMarks();
  renderSlotsList();
  renderTeamDock();
  renderTeamSynergy();
  setSlotsDrawerOpen(false);
}

export function createNewSlot() {
  const name = window.prompt("Nombre de la nueva partida:", `Partida ${state.marksState.slots.length + 1}`);
  if (name === null) return;
  const trimmed = name.trim();
  const slot = {
    id: `slot-${state.marksState.slots.length}-${Math.floor(Math.random() * 100000)}`,
    name: trimmed || `Partida ${state.marksState.slots.length + 1}`,
    liked: [],
    have: [],
    team: emptyTeam()
  };
  state.marksState.slots.push(slot);
  state.marksState.activeSlotId = slot.id;
  saveMarksState();
  rebuildActiveMarkSets();
  refreshAllRenderedCardMarks();
  renderSlotsList();
  renderTeamDock();
  renderTeamSynergy();
}

export function renameSlot(id) {
  const slot = state.marksState.slots.find((s) => s.id === id);
  if (!slot) return;
  const name = window.prompt("Nuevo nombre de la partida:", slot.name);
  if (name === null) return;
  const trimmed = name.trim();
  if (trimmed) slot.name = trimmed;
  saveMarksState();
  renderSlotsList();
}

export function deleteSlot(id) {
  if (state.marksState.slots.length <= 1) return;
  const slot = state.marksState.slots.find((s) => s.id === id);
  if (!slot) return;
  if (!window.confirm(`¿Eliminar la partida "${slot.name}" y sus marcados? Esta acción no se puede deshacer.`)) return;

  state.marksState.slots = state.marksState.slots.filter((s) => s.id !== id);
  if (state.marksState.activeSlotId === id) {
    state.marksState.activeSlotId = state.marksState.slots[0].id;
    rebuildActiveMarkSets();
    refreshAllRenderedCardMarks();
    renderTeamDock();
    renderTeamSynergy();
  }
  saveMarksState();
  renderSlotsList();
}

export function setSlotsDrawerOpen(isOpen) {
  slotsDrawer.classList.toggle("is-open", isOpen);
  slotsDrawer.setAttribute("aria-hidden", isOpen ? "false" : "true");
  slotsDrawerBackdrop.hidden = !isOpen;
  openSlotsBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
  if (isOpen) renderSlotsList();
}

export function setupSlotsDrawer() {
  openSlotsBtn.addEventListener("click", () => setSlotsDrawerOpen(true));
  closeSlotsBtn.addEventListener("click", () => setSlotsDrawerOpen(false));
  slotsDrawerBackdrop.addEventListener("click", () => setSlotsDrawerOpen(false));
  createSlotBtn.addEventListener("click", createNewSlot);
}
