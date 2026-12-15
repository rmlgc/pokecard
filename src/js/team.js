import {
  teamDock,
  teamDockHandle,
  teamDockCount,
  teamDockSlotsContainer,
  teamSynergyContainer,
  TEAM_SIZE,
  SPRITE_BASE_URL,
  GRAPHQL_URL,
  TYPE_EFFECTIVENESS_CACHE_KEY
} from "./dom.js";
import { state, pokemonById } from "./state.js";
import { fetchJson } from "./api.js";
import { getActiveSlot, saveMarksState, refreshAllRenderedCardMarks } from "./marks.js";
import { focusPokemonId } from "./search.js";

export function getActiveTeam() {
  return getActiveSlot().team;
}

export function isInActiveTeam(id) {
  return getActiveTeam().includes(id);
}

export function removeFromTeamSlot(index) {
  const team = getActiveTeam();
  team[index] = null;
  saveMarksState();
  refreshAllRenderedCardMarks();
  renderTeamDock();
  renderTeamSynergy();
}

export function handleTeamSlotDrop(targetIndex, payload) {
  if (!payload || typeof payload.id !== "number") return;
  const team = getActiveTeam();
  const { id, source, index: sourceIndex } = payload;

  if (source === "dock" && typeof sourceIndex === "number") {
    if (sourceIndex === targetIndex) return;
    const targetOccupant = team[targetIndex];
    team[targetIndex] = id;
    team[sourceIndex] = targetOccupant;
  } else {
    const existingIndex = team.indexOf(id);
    if (existingIndex !== -1) team[existingIndex] = null;
    team[targetIndex] = id;
  }

  saveMarksState();
  refreshAllRenderedCardMarks();
  renderTeamDock();
  renderTeamSynergy();
}

export function renderTeamDock() {
  const team = getActiveTeam();
  const filledCount = team.filter((id) => id !== null).length;
  teamDockCount.textContent = `${filledCount}/${TEAM_SIZE}`;

  teamDockSlotsContainer.replaceChildren();
  team.forEach((occupantId, index) => {
    const slotEl = document.createElement("div");
    slotEl.className = "team-dock-slot";

    if (occupantId !== null) {
      slotEl.classList.add("is-filled");
      const occupant = pokemonById.get(occupantId);
      slotEl.setAttribute("role", "button");
      slotEl.tabIndex = 0;
      slotEl.setAttribute("aria-label", occupant ? `Ir a ${occupant.name} en la lista` : "Ir a este Pokémon en la lista");
      slotEl.draggable = true;

      const img = document.createElement("img");
      img.src = `${SPRITE_BASE_URL}${occupantId}.png`;
      img.alt = occupant?.name || "";
      img.loading = "lazy";
      img.draggable = false;
      slotEl.appendChild(img);

      const activate = () => focusPokemonId(occupantId);
      slotEl.addEventListener("click", activate);
      slotEl.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          activate();
        }
      });

      slotEl.addEventListener("dragstart", (event) => {
        slotEl.classList.add("is-dragging");
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", JSON.stringify({ source: "dock", id: occupantId, index }));
      });
      slotEl.addEventListener("dragend", (event) => {
        slotEl.classList.remove("is-dragging");
        const rect = teamDock.getBoundingClientRect();
        const droppedOutside =
          event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
        if (droppedOutside) removeFromTeamSlot(index);
      });

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "team-dock-slot-remove";
      removeBtn.setAttribute("aria-label", "Quitar del equipo");
      removeBtn.textContent = "✕";
      removeBtn.addEventListener("click", (event) => {
        event.stopPropagation();
        removeFromTeamSlot(index);
      });
      slotEl.appendChild(removeBtn);
    } else {
      slotEl.textContent = `#${index + 1}`;
    }

    slotEl.addEventListener("dragover", (event) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      slotEl.classList.add("is-drop-target");
    });
    slotEl.addEventListener("dragleave", () => slotEl.classList.remove("is-drop-target"));
    slotEl.addEventListener("drop", (event) => {
      event.preventDefault();
      slotEl.classList.remove("is-drop-target");
      let payload = null;
      try {
        payload = JSON.parse(event.dataTransfer.getData("text/plain"));
      } catch {
        return;
      }
      handleTeamSlotDrop(index, payload);
    });

    teamDockSlotsContainer.appendChild(slotEl);
  });
}

export async function getTypeEffectivenessChart() {
  if (state.typeEffectivenessChart) return state.typeEffectivenessChart;

  try {
    const cached = localStorage.getItem(TYPE_EFFECTIVENESS_CACHE_KEY);
    if (cached) {
      state.typeEffectivenessChart = JSON.parse(cached);
      return state.typeEffectivenessChart;
    }
  } catch {
    // seguimos con el fetch si la caché local no se puede leer
  }

  const payload = await fetchJson(GRAPHQL_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      query: "query { typeefficacy(limit: 400) { damage_factor type { name } TypeByTargetTypeId { name } } }"
    })
  });

  const rows = payload?.data?.typeefficacy || [];
  const chart = {};
  rows.forEach((row) => {
    const attackName = row.type?.name;
    const targetName = row.TypeByTargetTypeId?.name;
    if (!attackName || !targetName) return;
    if (!chart[targetName]) chart[targetName] = {};
    chart[targetName][attackName] = row.damage_factor / 100;
  });

  state.typeEffectivenessChart = chart;
  try {
    localStorage.setItem(TYPE_EFFECTIVENESS_CACHE_KEY, JSON.stringify(chart));
  } catch {
    // sin caché persistente, el cálculo seguirá funcionando en memoria para esta sesión
  }
  return chart;
}

function combinedMultiplier(chart, memberTypes, attackTypeName) {
  return memberTypes.reduce((multiplier, defendingType) => {
    const factor = chart[defendingType]?.[attackTypeName];
    return multiplier * (typeof factor === "number" ? factor : 1);
  }, 1);
}

export async function renderTeamSynergy() {
  const team = getActiveTeam();
  const members = team
    .filter((id) => id !== null)
    .map((id) => pokemonById.get(id))
    .filter((pokemon) => pokemon && pokemon.types && pokemon.types.length > 0);

  if (members.length === 0) {
    teamSynergyContainer.replaceChildren();
    return;
  }

  let chart;
  try {
    chart = await getTypeEffectivenessChart();
  } catch {
    teamSynergyContainer.textContent = "No se pudo calcular la sinergia de tipos (sin conexión con la API).";
    return;
  }

  const attackTypeNames = Object.keys(chart[Object.keys(chart)[0]] || {});
  const weak = [];
  const resist = [];

  attackTypeNames.forEach((attackType) => {
    let weakCount = 0;
    let resistCount = 0;
    members.forEach((member) => {
      const multiplier = combinedMultiplier(chart, member.types, attackType);
      if (multiplier > 1) weakCount += 1;
      else if (multiplier < 1) resistCount += 1;
    });
    if (weakCount > 0) weak.push({ type: attackType, count: weakCount });
    if (resistCount > 0) resist.push({ type: attackType, count: resistCount });
  });

  weak.sort((a, b) => b.count - a.count);
  resist.sort((a, b) => b.count - a.count);

  teamSynergyContainer.replaceChildren();

  const buildRow = (label, entries) => {
    const row = document.createElement("div");
    row.className = "team-synergy-row";
    const labelEl = document.createElement("span");
    labelEl.className = "team-synergy-label";
    labelEl.textContent = label;
    row.appendChild(labelEl);
    entries.slice(0, 8).forEach(({ type, count }) => {
      const chip = document.createElement("span");
      chip.className = `synergy-chip type-${type}`;
      chip.textContent = `${type} ×${count}`;
      row.appendChild(chip);
    });
    return row;
  };

  if (weak.length > 0) teamSynergyContainer.appendChild(buildRow("Débil a:", weak));
  if (resist.length > 0) teamSynergyContainer.appendChild(buildRow("Resiste:", resist));
}

export function setTeamDockExpanded(isOpen) {
  teamDock.classList.toggle("is-expanded", isOpen);
  teamDockHandle.setAttribute("aria-expanded", isOpen ? "true" : "false");
}

export function setupTeamDock() {
  teamDockHandle.addEventListener("click", () => {
    setTeamDockExpanded(!teamDock.classList.contains("is-expanded"));
  });
  renderTeamDock();
  renderTeamSynergy();
}
