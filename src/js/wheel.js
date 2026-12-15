import {
  table,
  teamDock,
  markWheel,
  markWheelBackdrop,
  markWheelCloseBtn,
  WHEEL_INNER_SEGMENTS,
  TEAM_SIZE,
  SPRITE_BASE_URL,
  LONG_PRESS_MS,
  LONG_PRESS_MOVE_THRESHOLD
} from "./dom.js";
import { state, pokemonById } from "./state.js";
import { isMarked, toggleMark, saveMarksState, refreshAllRenderedCardMarks } from "./marks.js";
import { getActiveTeam, renderTeamDock, renderTeamSynergy, setTeamDockExpanded } from "./team.js";

export function buildMarkTriggerButton(id) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "mark-trigger-btn";
  btn.setAttribute("aria-label", "Marcar Pokémon");
  btn.textContent = "⋯";
  btn.addEventListener("click", (event) => {
    event.stopPropagation();
    openMarkWheel(id, event.clientX, event.clientY, btn);
  });
  return btn;
}

export function renderMarkWheelSegments() {
  const radius = 72;
  WHEEL_INNER_SEGMENTS.forEach(({ key, icon, label }, index) => {
    const angle = (2 * Math.PI * index) / WHEEL_INNER_SEGMENTS.length - Math.PI / 2;
    const dx = Math.round(Math.cos(angle) * radius);
    const dy = Math.round(Math.sin(angle) * radius);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = key === "team" ? "mark-wheel-segment mark-wheel-segment-team" : "mark-wheel-segment";
    btn.dataset.mark = key;
    btn.setAttribute("role", "menuitemcheckbox");
    btn.setAttribute("aria-checked", "false");
    btn.style.transform = `translate(${dx}px, ${dy}px)`;

    const iconEl = document.createElement("span");
    iconEl.className = "mark-wheel-icon";
    iconEl.textContent = icon;
    const labelEl = document.createElement("span");
    labelEl.textContent = label;
    btn.append(iconEl, labelEl);

    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      if (state.currentWheelPokemonId === null) return;
      if (key === "team") {
        toggleTeamPositionRing();
      } else {
        toggleMark(state.currentWheelPokemonId, key);
      }
    });

    markWheel.appendChild(btn);
  });

  renderTeamPositionRing();
}

export function renderTeamPositionRing() {
  const radius = 118;
  for (let index = 0; index < TEAM_SIZE; index += 1) {
    const angle = (2 * Math.PI * index) / TEAM_SIZE - Math.PI / 2;
    const dx = Math.round(Math.cos(angle) * radius);
    const dy = Math.round(Math.sin(angle) * radius);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "mark-wheel-position";
    btn.dataset.slotIndex = String(index);
    btn.setAttribute("role", "menuitemradio");
    btn.setAttribute("aria-checked", "false");
    btn.hidden = true;
    btn.style.transform = `translate(${dx}px, ${dy}px)`;

    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      if (state.currentWheelPokemonId !== null) {
        assignTeamSlot(index);
      }
    });

    markWheel.appendChild(btn);
  }
}

export function refreshTeamPositionRing() {
  const team = getActiveTeam();
  markWheel.querySelectorAll(".mark-wheel-position").forEach((btn) => {
    const index = Number(btn.dataset.slotIndex);
    const occupantId = team[index];
    const occupant = occupantId !== null ? pokemonById.get(occupantId) : null;
    const isCurrent = occupantId === state.currentWheelPokemonId;

    btn.classList.toggle("is-filled", occupantId !== null);
    btn.classList.toggle("is-current", isCurrent);
    btn.setAttribute("aria-checked", isCurrent ? "true" : "false");
    btn.replaceChildren();

    if (occupant) {
      const img = document.createElement("img");
      img.src = `${SPRITE_BASE_URL}${occupant.id}.png`;
      img.alt = "";
      img.loading = "lazy";
      btn.appendChild(img);
    } else {
      btn.textContent = `#${index + 1}`;
    }
  });
}

export function toggleTeamPositionRing() {
  const showing = markWheel.classList.toggle("show-positions");
  markWheel.querySelectorAll(".mark-wheel-position").forEach((btn) => {
    btn.hidden = !showing;
  });
  if (showing) refreshTeamPositionRing();
}

export function assignTeamSlot(index) {
  const team = getActiveTeam();
  if (team[index] === state.currentWheelPokemonId) {
    team[index] = null;
  } else {
    const existingIndex = team.indexOf(state.currentWheelPokemonId);
    if (existingIndex !== -1) team[existingIndex] = null;
    team[index] = state.currentWheelPokemonId;
  }
  saveMarksState();
  refreshAllRenderedCardMarks();
  renderTeamDock();
  renderTeamSynergy();
  updateMarkWheelSegmentVisual("team");
  toggleTeamPositionRing();
}

export function updateMarkWheelSegmentVisual(key) {
  if (state.currentWheelPokemonId === null) return;
  const btn = markWheel.querySelector(`.mark-wheel-segment[data-mark="${key}"]`);
  if (!btn) return;
  const active = isMarked(state.currentWheelPokemonId, key);
  btn.classList.toggle("is-active", active);
  btn.setAttribute("aria-checked", active ? "true" : "false");
}

export function openMarkWheel(pokemonId, clientX, clientY, triggerEl = null) {
  state.currentWheelPokemonId = pokemonId;
  state.wheelReturnFocusEl = triggerEl;

  const margin = 150;
  const x = Math.min(Math.max(clientX, margin), window.innerWidth - margin);
  const y = Math.min(Math.max(clientY, margin), window.innerHeight - margin);
  markWheel.style.left = `${x}px`;
  markWheel.style.top = `${y}px`;

  WHEEL_INNER_SEGMENTS.forEach(({ key }) => updateMarkWheelSegmentVisual(key));

  markWheelBackdrop.hidden = false;
  markWheel.hidden = false;

  const firstSegment = markWheel.querySelector(".mark-wheel-segment");
  if (firstSegment) firstSegment.focus();
}

export function closeMarkWheel() {
  markWheel.hidden = true;
  markWheelBackdrop.hidden = true;
  markWheel.classList.remove("show-positions");
  markWheel.querySelectorAll(".mark-wheel-position").forEach((btn) => {
    btn.hidden = true;
  });
  state.currentWheelPokemonId = null;
  if (state.wheelReturnFocusEl) {
    state.wheelReturnFocusEl.focus();
    state.wheelReturnFocusEl = null;
  }
}

export function findPokemonPreviewElement(target) {
  return target instanceof Element ? target.closest(".poke-preview") : null;
}

export function clearLongPress() {
  if (state.longPressState?.timerId) {
    window.clearTimeout(state.longPressState.timerId);
  }
  state.longPressState = null;
}

export function setupMarkWheelAndLongPress() {
  renderMarkWheelSegments();

  markWheelCloseBtn.addEventListener("click", closeMarkWheel);
  markWheelBackdrop.addEventListener("click", closeMarkWheel);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !markWheel.hidden) {
      closeMarkWheel();
    }
  });

  table.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const preview = findPokemonPreviewElement(event.target);
    if (!preview) return;
    const id = Number(preview.dataset.id);
    clearLongPress();
    state.longPressState = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      timerId: window.setTimeout(() => {
        if (state.longPressState) {
          openMarkWheel(id, state.longPressState.startX, state.longPressState.startY);
          state.longPressState.fired = true;
        }
      }, LONG_PRESS_MS)
    };
  });

  table.addEventListener("pointermove", (event) => {
    if (!state.longPressState || state.longPressState.pointerId !== event.pointerId) return;
    const dx = event.clientX - state.longPressState.startX;
    const dy = event.clientY - state.longPressState.startY;
    if (Math.hypot(dx, dy) > LONG_PRESS_MOVE_THRESHOLD) {
      clearLongPress();
    }
  });

  table.addEventListener("pointerup", clearLongPress);
  table.addEventListener("pointercancel", clearLongPress);
  table.addEventListener("contextmenu", (event) => {
    if (state.longPressState?.fired) {
      event.preventDefault();
    }
  });

  table.addEventListener("dragstart", (event) => {
    const preview = findPokemonPreviewElement(event.target);
    if (!preview) return;
    clearLongPress();
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", JSON.stringify({ source: "grid", id: Number(preview.dataset.id) }));

    preview.classList.add("is-drag-source");
    table.classList.add("is-dragging-to-team");
    teamDock.classList.add("is-drag-target");
    setTeamDockExpanded(true);
  });

  table.addEventListener("dragend", () => {
    table.querySelectorAll(".poke-preview.is-drag-source").forEach((el) => el.classList.remove("is-drag-source"));
    table.classList.remove("is-dragging-to-team");
    teamDock.classList.remove("is-drag-target");
  });
}
