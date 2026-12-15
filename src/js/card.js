import VanillaTilt from "vanilla-tilt";
import { SPRITE_BASE_URL, POKEAPI_URL } from "./dom.js";
import { state, pokemonCache, pokemonById } from "./state.js";
import { fetchJson } from "./api.js";
import { refreshCardLayout, updateSummary } from "./grid.js";
import { scheduleFilterRefresh } from "./filters.js";
import { isInActiveTeam } from "./team.js";
import { buildMarkBadges } from "./marks.js";
import { buildMarkTriggerButton } from "./wheel.js";

export function createTextElement(tag, text, className = "") {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.textContent = text;
  return el;
}

export function buildTypesList(types) {
  const container = document.createElement("div");
  container.className = "poke-types";

  types.forEach((typeName) => {
    const badge = createTextElement("span", typeName, `type-badge type-${typeName}`);
    container.appendChild(badge);
  });

  return container;
}

async function resolveFallbackSprite(id, img, card) {
  try {
    const pokemon = pokemonById.get(id);
    const url = pokemon?.url || `${POKEAPI_URL}${id}/`;
    let data = pokemonCache.get(url);
    if (!data) {
      data = await fetchJson(url);
      pokemonCache.set(url, data);
    }
    const fallbackUrl =
      data.sprites?.front_default ||
      data.sprites?.front_shiny ||
      data.sprites?.other?.["official-artwork"]?.front_default ||
      "";
    if (fallbackUrl && img.src !== fallbackUrl) {
      img.src = fallbackUrl;
      return;
    }
  } catch (error) {
    console.warn(`No se pudo resolver sprite alternativo para #${id}:`, error);
  }

  img.remove();
  refreshCardLayout(card);
}

export function createSpriteImage({ name, id, spriteUrl, deferSrc = false }) {
  const img = document.createElement("img");
  img.alt = name;
  img.loading = "lazy";
  img.width = 160;
  img.height = 160;
  img.draggable = false;

  if (deferSrc) {
    img.dataset.src = spriteUrl;
  } else {
    img.src = spriteUrl;
  }

  img.addEventListener("load", () => {
    refreshCardLayout(img.closest(".poke-preview"));
  }, { once: true });

  img.addEventListener("error", () => {
    if (img.dataset.fallbackAttempted === "true") {
      const card = img.closest(".poke-preview");
      img.remove();
      refreshCardLayout(card);
      return;
    }
    img.dataset.fallbackAttempted = "true";
    resolveFallbackSprite(id, img, img.closest(".poke-preview"));
  });

  return img;
}

export function buildCardContent({
  name,
  id,
  height,
  weight,
  baseExperience,
  order,
  types = [],
  spriteUrl,
  deferSprite = false,
  isPlaceholder = false
}) {
  const pokeCard = document.createElement("div");
  pokeCard.className = isPlaceholder ? "poke-card poke-card-placeholder" : "poke-card";

  const pokeBody = document.createElement("div");
  pokeBody.className = "poke-body";

  const title = createTextElement("h1", name);
  const numberLine = document.createElement("p");
  numberLine.appendChild(createTextElement("small", `Nº: ${id}`));

  pokeBody.append(title, numberLine);

  if (!isPlaceholder) {
    if (types.length > 0) {
      pokeBody.appendChild(buildTypesList(types));
    }

    const heightText = height !== null && height !== undefined ? `${(height / 10).toFixed(1)} m` : "—";
    const weightText = weight !== null && weight !== undefined ? `${(weight / 10).toFixed(1)} kg` : "—";
    const expText = baseExperience !== null && baseExperience !== undefined ? String(baseExperience) : "—";
    const orderText = order !== null && order !== undefined ? String(order) : "—";

    pokeBody.append(
      createTextElement("p", `Altura: ${heightText} · Peso: ${weightText}`),
      createTextElement("p", `Exp. base: ${expText} · Orden: ${orderText}`)
    );

    if (spriteUrl) {
      pokeBody.appendChild(
        createSpriteImage({
          name,
          id,
          spriteUrl,
          deferSrc: deferSprite
        })
      );
    }
  } else {
    pokeBody.appendChild(createTextElement("p", "Cargando detalles...", "poke-loading"));
  }

  pokeCard.appendChild(pokeBody);
  const holoFoil = document.createElement("div");
  holoFoil.className = "card-holo-foil";
  pokeCard.append(holoFoil, buildMarkBadges(id), buildMarkTriggerButton(id));
  return pokeCard;
}

export function createCardElement(pokemon) {
  const div = document.createElement("div");
  div.className = "poke-preview";
  div.dataset.id = pokemon.idStr;
  div.dataset.loaded = pokemon.loaded ? "true" : "false";
  div.classList.toggle("is-in-team", isInActiveTeam(pokemon.id));
  div.draggable = true;
  div.__pokemon = pokemon;

  if (pokemon.loaded) {
    div.appendChild(
      buildCardContent({
        name: pokemon.name,
        id: pokemon.id,
        height: pokemon.height,
        weight: pokemon.weight,
        baseExperience: pokemon.baseExperience,
        order: pokemon.order,
        types: pokemon.types,
        spriteUrl: `${SPRITE_BASE_URL}${pokemon.id}.png`,
        deferSprite: true,
        isPlaceholder: false
      })
    );
  } else {
    div.appendChild(
      buildCardContent({
        name: pokemon.name,
        id: pokemon.id,
        isPlaceholder: true
      })
    );
  }

  return div;
}

export function syncTiltForCard(pokeCard) {
  if (!pokeCard) return;
  if (state.prefersReducedMotion && !state.forceTiltOverride) {
    if (pokeCard.vanillaTilt) {
      pokeCard.vanillaTilt.destroy();
    }
    return;
  }
  if (!pokeCard.vanillaTilt) {
    VanillaTilt.init(pokeCard, {
      glare: true,
      "max-glare": 0.2
    });
    pokeCard.addEventListener("tiltChange", (event) => {
      const { percentageX, percentageY } = event.detail || {};
      if (typeof percentageX === "number") pokeCard.style.setProperty("--holo-x", `${percentageX}%`);
      if (typeof percentageY === "number") pokeCard.style.setProperty("--holo-y", `${percentageY}%`);
    });

    // vanilla-tilt solo escucha eventos de ratón (mouseenter/mousemove/mouseleave); en
    // pantallas táctiles el tilt nunca giraría si no reenviamos el toque a sus propios
    // métodos públicos, que ya calculan el ángulo/el brillo correctamente.
    pokeCard.addEventListener(
      "touchstart",
      () => pokeCard.vanillaTilt?.onMouseEnter(),
      { passive: true }
    );
    pokeCard.addEventListener(
      "touchmove",
      (event) => {
        const touch = event.touches[0];
        if (touch) pokeCard.vanillaTilt?.onMouseMove({ clientX: touch.clientX, clientY: touch.clientY });
      },
      { passive: true }
    );
    const endTouchTilt = () => pokeCard.vanillaTilt?.onMouseLeave();
    pokeCard.addEventListener("touchend", endTouchTilt);
    pokeCard.addEventListener("touchcancel", endTouchTilt);
  }
}

export function activateVisibleFullCard(card) {
  const img = card.querySelector("img[data-src]");
  if (img && !img.src) {
    img.src = img.dataset.src;
    delete img.dataset.src;
  }

  const pokeCard = card.querySelector(".poke-card");
  if (pokeCard) {
    card.dataset.tiltActivated = "true";
    syncTiltForCard(pokeCard);
  }
}

export function updateStoredPokemonFromRest(pokemon, data) {
  const types = (data.types || []).map((entry) => entry.type.name.toLowerCase());
  const wasLoaded = pokemon.loaded;

  pokemon.height = data.height ?? null;
  pokemon.weight = data.weight ?? null;
  pokemon.baseExperience = data.base_experience ?? null;
  pokemon.order = data.order ?? null;
  pokemon.orderStr = pokemon.order !== null ? String(pokemon.order) : "";
  pokemon.isDefault = Boolean(data.is_default);
  pokemon.types = types;
  pokemon.typesSet = new Set(types);
  pokemon.typesText = types.join(",");
  pokemon.loaded = true;

  if (!wasLoaded) {
    state.loadedCount += 1;
  }
}

export function renderPokemonCard(card, data) {
  const id = Number(card.dataset.id);
  const pokemon = pokemonById.get(id);
  if (pokemon) {
    updateStoredPokemonFromRest(pokemon, data);
    updateSummary();
  }

  const previousTilt = card.querySelector(".poke-card")?.vanillaTilt;
  if (previousTilt) {
    previousTilt.destroy();
  }

  const types = (data.types || []).map((entry) => entry.type.name.toLowerCase());
  const spriteUrl =
    data.sprites?.front_default ||
    data.sprites?.front_shiny ||
    data.sprites?.other?.["official-artwork"]?.front_default ||
    "";

  card.dataset.loaded = "true";

  const pokeCard = buildCardContent({
    name: data.name,
    id: data.id,
    height: data.height,
    weight: data.weight,
    baseExperience: data.base_experience,
    order: data.order,
    types,
    spriteUrl,
    deferSprite: false,
    isPlaceholder: false
  });

  if (!state.prefersReducedMotion) {
    pokeCard.classList.add("poke-card-reveal");
  }

  card.replaceChildren(pokeCard);
  card.dataset.tiltActivated = "true";
  syncTiltForCard(pokeCard);
  refreshCardLayout(card);
  scheduleFilterRefresh();
}

export function renderCardError(card) {
  const body = card.querySelector(".poke-body");
  if (!body) return;

  const statusText = body.querySelector(".poke-loading");
  if (statusText) {
    statusText.textContent = "No se pudieron cargar los detalles.";
  }
}

export async function fetchRestDetailsForPokemon(pokemon, card = null) {
  if (!pokemon || pokemon.loaded) return;

  try {
    let data = pokemonCache.get(pokemon.url);
    if (!data) {
      data = await fetchJson(pokemon.url);
      pokemonCache.set(pokemon.url, data);
    }

    if (card && card.isConnected) {
      renderPokemonCard(card, data);
    } else {
      updateStoredPokemonFromRest(pokemon, data);
      updateSummary();
      scheduleFilterRefresh();
    }
  } catch (error) {
    if (card && card.isConnected) {
      renderCardError(card);
    }
    console.error("Error al cargar los detalles del Pokémon:", error);
  }
}
