import type { Movie, ScoredMovie } from "../types";

export function genreJaccard(left: Movie, right: Movie): number {
  const a = new Set(left.genres);
  const b = new Set(right.genres);
  if (a.size === 0 && b.size === 0) return 0;
  let intersection = 0;
  for (const genre of a) if (b.has(genre)) intersection += 1;
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/** Average pairwise distance between genre sets. 1 means no shared genres. */
export function intraListDiversity(movies: Movie[]): number {
  if (movies.length < 2) return 0;
  let sum = 0;
  let pairs = 0;
  for (let i = 0; i < movies.length; i++) {
    for (let j = i + 1; j < movies.length; j++) {
      sum += 1 - genreJaccard(movies[i], movies[j]);
      pairs += 1;
    }
  }
  return sum / pairs;
}

export function meanPopularity(items: ScoredMovie[]): number {
  if (items.length === 0) return 0;
  return items.reduce((sum, item) => sum + item.parts.popularity, 0) / items.length;
}

export function jaccardIds(left: ScoredMovie[], right: ScoredMovie[]): number {
  const a = new Set(left.map((item) => item.movie.id));
  const b = new Set(right.map((item) => item.movie.id));
  if (a.size === 0 && b.size === 0) return 1;
  let intersection = 0;
  for (const id of a) if (b.has(id)) intersection += 1;
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function diversify(ranked: ScoredMovie[], limit: number, lambda = 0.72): ScoredMovie[] {
  const pool = ranked.slice(0, Math.max(limit * 5, limit));
  const chosen: ScoredMovie[] = [];
  const used = new Set<string>();
  while (chosen.length < limit) {
    let best: ScoredMovie | null = null;
    let bestValue = Number.NEGATIVE_INFINITY;
    for (const item of pool) {
      if (used.has(item.movie.id)) continue;
      let redundancy = 0;
      for (const previous of chosen) {
        redundancy = Math.max(redundancy, genreJaccard(item.movie, previous.movie));
      }
      const value = lambda * item.score - (1 - lambda) * redundancy;
      if (value > bestValue) {
        bestValue = value;
        best = item;
      }
    }
    if (!best) break;
    used.add(best.movie.id);
    chosen.push(best);
  }
  return chosen;
}
