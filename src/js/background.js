import { table } from "./dom.js";
import { state } from "./state.js";

const typeBgColorCache = new Map();

function getTypeBgColor(typeName) {
  if (typeBgColorCache.has(typeName)) return typeBgColorCache.get(typeName);
  const probe = document.createElement("span");
  probe.className = `type-badge type-${typeName}`;
  probe.style.position = "absolute";
  probe.style.visibility = "hidden";
  probe.style.pointerEvents = "none";
  document.body.appendChild(probe);
  const value = getComputedStyle(probe).getPropertyValue("--type-bg").trim() || "rgb(104 160 144)";
  document.body.removeChild(probe);
  typeBgColorCache.set(typeName, value);
  return value;
}

function withAlpha(rgbColor, alphaPercent) {
  return rgbColor.replace(/\)\s*$/, ` / ${alphaPercent}%)`);
}

const bgColorLayers = [document.getElementById("bg-layer-a"), document.getElementById("bg-layer-b")];

function buildVisibleCardGradient() {
  const previews = table.querySelectorAll(".poke-preview");
  const stops = [];

  previews.forEach((preview) => {
    const rect = preview.getBoundingClientRect();
    if (rect.width === 0 || rect.bottom <= 0 || rect.top >= window.innerHeight || rect.right <= 0 || rect.left >= window.innerWidth) {
      return;
    }

    const pokemon = preview.__pokemon;
    if (!pokemon || !pokemon.types || pokemon.types.length === 0) return;

    const centerX = (((rect.left + rect.right) / 2) / window.innerWidth) * 100;
    const centerY = (((rect.top + rect.bottom) / 2) / window.innerHeight) * 100;
    const radiusPercent = Math.min(45, Math.max(16, ((rect.width / window.innerWidth) * 100) * 1.6));

    pokemon.types.slice(0, 2).forEach((typeName) => {
      const color = withAlpha(getTypeBgColor(typeName), 50);
      stops.push(`radial-gradient(circle at ${centerX.toFixed(1)}% ${centerY.toFixed(1)}%, ${color} 0%, transparent ${radiusPercent.toFixed(1)}%)`);
    });
  });

  return stops.join(", ");
}

function applyGradientInstant(gradient) {
  const layer = bgColorLayers[state.activeBgLayerIndex];
  if (layer) layer.style.backgroundImage = gradient || "none";
}

function applyGradientWithCrossfade(gradient) {
  const nextIndex = 1 - state.activeBgLayerIndex;
  const nextLayer = bgColorLayers[nextIndex];
  const currentLayer = bgColorLayers[state.activeBgLayerIndex];
  if (!nextLayer || !currentLayer) return;

  nextLayer.style.backgroundImage = gradient || "none";
  // Fuerza un reflow para que el navegador registre el nuevo backgroundImage antes de
  // animar la opacidad; si no, a veces colapsa ambos cambios en un único salto sin transición.
  void nextLayer.offsetWidth;
  nextLayer.classList.add("is-active");
  currentLayer.classList.remove("is-active");
  state.activeBgLayerIndex = nextIndex;
}

// Dos estrategias según el origen del cambio: un recorte/orden nuevo es un salto discreto de
// contenido (el crossfade de opacidad lo disimula bien); el scroll es continuo, así que cruzar
// opacidades ahí solo genera tirones (cada evento de scroll interrumpía el fundido anterior a
// medio camino). Para scroll/resize escribimos directamente, como mucho una vez por frame.
function updateBackgroundFromVisibleCards() {
  applyGradientWithCrossfade(buildVisibleCardGradient());
}

export function scheduleBackgroundColorUpdate() {
  if (state.bgUpdateFrameId !== null) return;
  state.bgUpdateFrameId = requestAnimationFrame(() => {
    state.bgUpdateFrameId = null;
    updateBackgroundFromVisibleCards();
  });
}

export function scheduleBackgroundColorUpdateInstant() {
  if (state.bgUpdateFrameId !== null) return;
  state.bgUpdateFrameId = requestAnimationFrame(() => {
    state.bgUpdateFrameId = null;
    applyGradientInstant(buildVisibleCardGradient());
  });
}
