import { POKEAPI_URL, GRAPHQL_URL } from "./dom.js";
import { readCachedIndex, writeCachedIndex } from "./cache.js";

export function buildGraphQLIndexQuery(typesFieldName, statsFieldName, specyFieldName) {
  return `
    query GetAllPokemonIndex {
      pokemon(order_by: { id: asc }) {
        id
        name
        base_experience
        height
        weight
        order
        is_default
        ${typesFieldName} {
          type {
            name
          }
        }
        ${statsFieldName} {
          base_stat
          stat {
            name
          }
        }
        ${specyFieldName} {
          is_legendary
          is_mythical
          generation {
            name
            region {
              name
            }
          }
          pokemoncolor {
            name
          }
        }
      }
    }
  `;
}

const STAT_API_NAME_TO_FIELD = {
  hp: "hp",
  attack: "atk",
  defense: "def",
  "special-attack": "spa",
  "special-defense": "spd",
  speed: "spe"
};

export function normalizeStatsFromGraphQL(pokemonstats) {
  if (!Array.isArray(pokemonstats) || pokemonstats.length === 0) return null;
  const stats = {};
  pokemonstats.forEach((entry) => {
    const apiName = entry?.stat?.name;
    const statKey = STAT_API_NAME_TO_FIELD[apiName];
    if (statKey) stats[statKey] = entry.base_stat;
  });
  return stats;
}

export function normalizePokemonRecord({
  id,
  name,
  baseExperience = null,
  height = null,
  weight = null,
  order = null,
  isDefault = true,
  types = [],
  rarity = null,
  generation = null,
  region = null,
  color = null,
  stats = null,
  url = `${POKEAPI_URL}${id}/`,
  loaded = false
}) {
  const normalizedTypes = types.map((t) => t.toLowerCase());
  const slug = name.toLowerCase();
  return {
    id,
    idStr: String(id),
    name,
    slug,
    url,
    baseExperience,
    height,
    weight,
    order,
    orderStr: order !== null && order !== undefined ? String(order) : "",
    isDefault: Boolean(isDefault),
    types: normalizedTypes,
    typesSet: new Set(normalizedTypes),
    typesText: normalizedTypes.join(","),
    rarity,
    generation,
    region,
    color,
    stats,
    loaded
  };
}

export function extractIdFromUrl(resourceUrl) {
  const match = resourceUrl.match(/\/(\d+)\/?$/);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

export async function fetchJson(resourceUrl, options) {
  const response = await fetch(resourceUrl, options);
  if (!response.ok) {
    throw new Error(`Error HTTP ${response.status} al consultar ${resourceUrl}`);
  }
  return response.json();
}

async function fetchGraphQLIndexWithField(typesFieldName, statsFieldName, specyFieldName) {
  const payload = await fetchJson(GRAPHQL_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: JSON.stringify({
      query: buildGraphQLIndexQuery(typesFieldName, statsFieldName, specyFieldName)
    })
  });

  if (Array.isArray(payload.errors) && payload.errors.length > 0) {
    throw new Error(payload.errors.map((err) => err.message).join("; "));
  }

  const rows = payload?.data?.pokemon;
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error("Respuesta GraphQL sin registros de Pokémon.");
  }

  return rows.map((entry) => {
    const rawTypes = entry[typesFieldName] || [];
    const species = entry[specyFieldName] || null;
    const rarity = species ? (species.is_legendary ? "legendary" : species.is_mythical ? "mythical" : "normal") : null;
    const generationName = species?.generation?.name || null;
    const generation = generationName ? generationName.replace("generation-", "") : null;
    const region = species?.generation?.region?.name || null;
    const color = species?.pokemoncolor?.name || null;
    return normalizePokemonRecord({
      id: entry.id,
      name: entry.name,
      baseExperience: entry.base_experience,
      height: entry.height,
      weight: entry.weight,
      order: entry.order,
      isDefault: entry.is_default,
      types: rawTypes.map((item) => item?.type?.name).filter(Boolean),
      rarity,
      generation,
      region,
      color,
      stats: normalizeStatsFromGraphQL(entry[statsFieldName]),
      loaded: true
    });
  });
}

export async function getFullIndexViaGraphQL() {
  const cachedItems = readCachedIndex();
  if (cachedItems) {
    return cachedItems;
  }

  let items;
  try {
    items = await fetchGraphQLIndexWithField("pokemontypes", "pokemonstats", "pokemonspecy");
  } catch (primaryError) {
    console.warn("Reintentando consulta GraphQL con nombres de campo snake_case:", primaryError.message);
    items = await fetchGraphQLIndexWithField("pokemon_types", "pokemon_stats", "pokemon_specy");
  }

  writeCachedIndex(items);
  return items;
}

export async function getAllPokemonsViaRest() {
  const initialData = await fetchJson(`${POKEAPI_URL}?limit=1`);
  const fullData = await fetchJson(`${POKEAPI_URL}?limit=${initialData.count}`);
  return fullData.results.map(({ name, url }) =>
    normalizePokemonRecord({
      id: extractIdFromUrl(url),
      name,
      url,
      loaded: false
    })
  );
}
