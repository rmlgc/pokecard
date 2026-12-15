import { CACHE_KEY, CACHE_TTL_MS, CACHE_TUPLE_LENGTH } from "./dom.js";
import { normalizePokemonRecord } from "./api.js";

export function readCachedIndex() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.items)) return null;
    if (Date.now() - Number(parsed.timestamp) > CACHE_TTL_MS) return null;
    // Rechazar cachés escritas por una versión anterior del esquema (tuplas más
    // cortas, p. ej. sin rarity/generation/region/color/stats) aunque compartan
    // la misma CACHE_KEY: de lo contrario esos campos quedarían en null durante
    // todo el TTL, con isFullIndex=true y las secciones de filtro visibles pero
    // devolviendo 0 resultados en silencio.
    if (!parsed.items.every((tuple) => Array.isArray(tuple) && tuple.length === CACHE_TUPLE_LENGTH)) {
      return null;
    }

    return parsed.items.map((tuple) =>
      normalizePokemonRecord({
        id: tuple[0],
        name: tuple[1],
        baseExperience: tuple[2],
        height: tuple[3],
        weight: tuple[4],
        order: tuple[5],
        isDefault: tuple[6] === 1,
        types: tuple[7] || [],
        rarity: tuple[8] ?? null,
        generation: tuple[9] ?? null,
        region: tuple[10] ?? null,
        color: tuple[11] ?? null,
        stats: tuple[12] ?? null,
        loaded: true
      })
    );
  } catch {
    return null;
  }
}

export function writeCachedIndex(items) {
  try {
    const compactTuples = items.map((p) => [
      p.id,
      p.name,
      p.baseExperience,
      p.height,
      p.weight,
      p.order,
      p.isDefault ? 1 : 0,
      p.types,
      p.rarity,
      p.generation,
      p.region,
      p.color,
      p.stats
    ]);
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({
        timestamp: Date.now(),
        items: compactTuples
      })
    );
  } catch (error) {
    console.warn("No se pudo guardar la caché local del índice:", error);
  }
}
