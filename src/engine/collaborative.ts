import type { Movie } from "../types";

const USER_COUNT = 96;
const SEED = 20251205;
const NEIGHBORS = 80;

export type Neighbor = { id: string; sim: number };

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Item-item cosine on implicit watches from a simulated audience.
 * Each synthetic viewer prefers two genres and watches a film with
 * probability 0.004 + 0.8 * genre overlap. A watch is 1. Films they
 * skip stay 0, so similarity is co-watch cosine, not a rating prediction.
 * Mean-centering is intentionally not used: viewers who love every film
 * they touch would otherwise contribute a zero vector.
 */
export function buildItemNeighbors(movies: Movie[]): Map<string, Neighbor[]> {
  const random = mulberry32(SEED);
  const genreCounts = new Map<string, number>();
  for (const movie of movies) {
    for (const genre of movie.genres) genreCounts.set(genre, (genreCounts.get(genre) ?? 0) + 1);
  }
  const genres = [...genreCounts.keys()];
  if (genres.length === 0) return new Map();
  const weights = genres.map((genre) => 1 / Math.sqrt(genreCounts.get(genre) ?? 1));
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);

  const drawGenre = () => {
    let cursor = random() * weightSum;
    for (let index = 0; index < genres.length; index++) {
      cursor -= weights[index];
      if (cursor <= 0) return genres[index];
    }
    return genres[genres.length - 1];
  };

  const norms = new Float64Array(movies.length);
  const dots = new Map<number, Map<number, number>>();

  for (let user = 0; user < USER_COUNT; user++) {
    const prefs = new Set<string>([drawGenre(), drawGenre()]);
    const watched: number[] = [];
    movies.forEach((movie, index) => {
      const overlap = movie.genres.filter((genre) => prefs.has(genre)).length / prefs.size;
      if (random() > 0.004 + 0.8 * overlap) return;
      watched.push(index);
    });
    if (watched.length < 2) continue;
    for (const index of watched) norms[index] += 1;
    for (let left = 0; left < watched.length; left++) {
      for (let right = left + 1; right < watched.length; right++) {
        const lo = Math.min(watched[left], watched[right]);
        const hi = Math.max(watched[left], watched[right]);
        let row = dots.get(lo);
        if (!row) {
          row = new Map();
          dots.set(lo, row);
        }
        row.set(hi, (row.get(hi) ?? 0) + 1);
      }
    }
  }

  for (let index = 0; index < norms.length; index++) norms[index] = Math.sqrt(norms[index]);

  const buckets: Neighbor[][] = movies.map(() => []);
  for (const [left, row] of dots) {
    if (norms[left] === 0) continue;
    for (const [right, dot] of row) {
      if (norms[right] === 0) continue;
      const sim = dot / (norms[left] * norms[right]);
      if (sim <= 0.12) continue;
      buckets[left].push({ id: movies[right].id, sim });
      buckets[right].push({ id: movies[left].id, sim });
    }
  }

  const neighbors = new Map<string, Neighbor[]>();
  movies.forEach((movie, index) => {
    buckets[index].sort((a, b) => b.sim - a.sim);
    neighbors.set(movie.id, buckets[index].slice(0, NEIGHBORS));
  });
  return neighbors;
}

export const COLLABORATIVE_COHORT = USER_COUNT;
export const COLLABORATIVE_NEIGHBORS = NEIGHBORS;
