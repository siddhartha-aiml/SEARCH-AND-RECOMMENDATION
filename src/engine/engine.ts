import { buildItemNeighbors, type Neighbor } from "./collaborative";
import { diversify, genreJaccard } from "./metrics";
import { levenshtein, queryTokens, tokenize, unique, formatViews } from "./text";
import { averageVectors, buildTfidf, cosine, topTerms, vectorForTokens, type Sparse } from "./tfidf";
import {
  DEFAULT_WEIGHTS,
  type BakeoffReport,
  type Movie,
  type Profile,
  type RecommendOptions,
  type ScoredMovie,
  type Weights,
} from "../types";

const ROW_GENRES = [
  "Action",
  "Comedy",
  "Drama",
  "Horror",
  "Thriller",
  "Science Fiction",
  "Romance",
  "Adventure",
  "Crime",
  "Animated",
  "Fantasy",
  "Mystery",
  "Family",
  "Documentary",
  "War",
  "Biography",
  "Musical",
  "Western",
  "Sports",
  "Supernatural",
  "History",
];

export type Engine = {
  movies: Movie[];
  movieById: (id: string) => Movie | undefined;
  popularityOf: (movie: Movie) => number;
  searchLexical: (query: string, limit?: number) => ScoredMovie[];
  searchTfidf: (query: string, limit?: number) => ScoredMovie[];
  recommendForSeed: (id: string, options?: RecommendOptions) => ScoredMovie[];
  recommendForProfile: (profile: Profile, options?: RecommendOptions) => ScoredMovie[];
  byMethod: (
    method: "content" | "collaborative" | "popularity" | "hybrid",
    source: { seedId?: string; profile?: Profile },
    options?: RecommendOptions,
  ) => ScoredMovie[];
  trending: (limit?: number) => Movie[];
  genreRows: () => { genre: string; movies: Movie[] }[];
  bakeoff: (sampleSize?: number) => BakeoffReport;
};

export function createEngine(movies: Movie[]): Engine {
  const byId = new Map(movies.map((movie) => [movie.id, movie]));
  const docs = movies.map(documentText);
  const { vectors, idf } = buildTfidf(docs);
  const vectorById = new Map(movies.map((movie, index) => [movie.id, vectors[index]]));
  const neighbors = buildItemNeighbors(movies);
  const logs = movies.map((movie) => Math.log1p(movie.views));
  const minLog = Math.min(...logs);
  const maxLog = Math.max(...logs);

  const popularityOf = (movie: Movie) => {
    if (maxLog === minLog) return 0;
    return (Math.log1p(movie.views) - minLog) / (maxLog - minLog);
  };

  const emptyParts = { content: 0, collaborative: 0, popularity: 0 };

  const searchLexical = (query: string, limit = 24): ScoredMovie[] => {
    const cleaned = query.trim();
    if (!cleaned) return [];
    const scored: ScoredMovie[] = [];
    for (const movie of movies) {
      const match = lexicalMatch(movie, cleaned);
      if (match.score < 18) continue;
      scored.push({
        movie,
        score: Math.min(match.score, 100) / 100,
        parts: { ...emptyParts, content: Math.min(match.score, 100) / 100 },
        reasons: match.reasons,
      });
    }
    scored.sort((a, b) => b.score - a.score || b.movie.views - a.movie.views);
    return scored.slice(0, limit);
  };

  const searchTfidf = (query: string, limit = 24): ScoredMovie[] => {
    const tokens = queryTokens(query);
    if (tokens.length === 0) return [];
    const queryVector = vectorForTokens(tokens, idf);
    if (queryVector.size === 0) return [];
    const scored: ScoredMovie[] = [];
    movies.forEach((movie, index) => {
      const similarity = cosine(queryVector, vectors[index]);
      if (similarity <= 0.02) return;
      const terms = topTerms(queryVector, vectors[index]);
      const genres = sharedGenreTokens(movie, tokens);
      const reasons = [
        terms.length ? `Overlapping words: ${terms.join(", ")}` : "",
        genres.length ? `Genre: ${genres.join(", ")}` : "",
      ].filter(Boolean);
      scored.push({
        movie,
        score: similarity,
        parts: { ...emptyParts, content: similarity },
        reasons: reasons.length ? reasons : ["Similar wording in the catalog text"],
      });
    });
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit);
  };

  const scoreCatalog = (
    contentOf: (movie: Movie, index: number) => number,
    collaborativeOf: (movie: Movie) => number,
    reasonOf: (movie: Movie, index: number, parts: ScoredMovie["parts"]) => string[],
    options?: RecommendOptions,
  ): ScoredMovie[] => {
    const weights = normalizeWeights(options?.weights ?? DEFAULT_WEIGHTS);
    const excluded = new Set(options?.excludeIds ?? []);
    const limit = options?.limit ?? 12;
    const rows: ScoredMovie[] = [];
    movies.forEach((movie, index) => {
      if (excluded.has(movie.id)) return;
      const parts = {
        content: clamp01(contentOf(movie, index)),
        collaborative: clamp01(collaborativeOf(movie)),
        popularity: popularityOf(movie),
      };
      const score =
        weights.content * parts.content +
        weights.collaborative * parts.collaborative +
        weights.popularity * parts.popularity;
      rows.push({ movie, score, parts, reasons: reasonOf(movie, index, parts) });
    });
    rows.sort((a, b) => b.score - a.score || b.parts.popularity - a.parts.popularity);
    return options?.diversify ? diversify(rows, limit) : rows.slice(0, limit);
  };

  const contentFromVector = (query: Sparse, anchors: Movie[]) => (_movie: Movie, index: number) => {
    const text = clamp01(cosine(query, vectors[index]));
    const genre = anchors.reduce((best, anchor) => Math.max(best, genreJaccard(anchor, movies[index])), 0);
    return 0.62 * text + 0.38 * genre;
  };

  const cfLookup = (seedId: string) => {
    const table = new Map((neighbors.get(seedId) ?? []).map((neighbor) => [neighbor.id, neighbor.sim]));
    return (movie: Movie) => table.get(movie.id) ?? 0;
  };

  const recommendForSeed = (id: string, options?: RecommendOptions) => {
    const seed = byId.get(id);
    const vector = vectorById.get(id);
    if (!seed || !vector) return [];
    const excluded = new Set([id, ...(options?.excludeIds ?? [])]);
    const collaborativeOf = cfLookup(id);
    return scoreCatalog(
      contentFromVector(vector, [seed]),
      collaborativeOf,
      (movie, index, parts) => seedReasons(seed, movie, vectors[index], vector, parts, neighbors.get(id)),
      { ...options, excludeIds: [...excluded] },
    );
  };

  const recommendForProfile = (profile: Profile, options?: RecommendOptions) => {
    const signals = profileSignals(profile);
    const excluded = new Set([...(options?.excludeIds ?? []), ...signals.map((signal) => signal.id)]);
    if (signals.length === 0) {
      return scoreCatalog(
        () => 0,
        () => 0,
        (movie) => [`Cold start · ${formatViews(movie.views)} Wikipedia views in 2025`],
        { ...options, excludeIds: [...excluded], weights: { content: 0, collaborative: 0, popularity: 1 } },
      );
    }
    const anchors = signals
      .map((signal) => byId.get(signal.id))
      .filter((movie): movie is Movie => Boolean(movie));
    const profileVector = averageVectors(
      signals.flatMap((signal) => {
        const vector = vectorById.get(signal.id);
        return vector ? [{ vector, weight: signal.weight }] : [];
      }),
    );
    const collaborativeScores = collaborativeFromHistory(signals, neighbors);
    const maxCollaborative = Math.max(0, ...collaborativeScores.values());
    return scoreCatalog(
      contentFromVector(profileVector, anchors),
      (movie) => (maxCollaborative === 0 ? 0 : (collaborativeScores.get(movie.id) ?? 0) / maxCollaborative),
      (movie, index, parts) => profileReasons(movie, vectors[index], profileVector, parts, signals, byId),
      { ...options, excludeIds: [...excluded] },
    );
  };

  const byMethod = (
    method: "content" | "collaborative" | "popularity" | "hybrid",
    source: { seedId?: string; profile?: Profile },
    options?: RecommendOptions,
  ): ScoredMovie[] => {
    const weights = methodWeights(method, options?.weights ?? DEFAULT_WEIGHTS);
    if (source.seedId) return recommendForSeed(source.seedId, { ...options, weights });
    if (source.profile) return recommendForProfile(source.profile, { ...options, weights });
    return [];
  };

  const trending = (limit = 18) =>
    [...movies].sort((a, b) => b.views - a.views || a.title.localeCompare(b.title)).slice(0, limit);

  const genreRows = () =>
    ROW_GENRES.flatMap((genre) => {
      const rows = movies
        .filter((movie) => movie.genres.includes(genre))
        .sort((a, b) => b.views - a.views);
      if (rows.length < 8) return [];
      return [{ genre, movies: rows.slice(0, 24) }];
    });

  const bakeoff = (sampleSize = 40): BakeoffReport => {
    const random = mulberry32(20251205);
    const order = movies.map((_, index) => index);
    for (let index = order.length - 1; index > 0; index--) {
      const swap = Math.floor(random() * (index + 1));
      [order[index], order[swap]] = [order[swap], order[index]];
    }
    const sample: Movie[] = [];
    for (const index of order) {
      const movie = movies[index];
      if (plotFragment(movie).split(/\s+/).filter(Boolean).length < 4) continue;
      if (movie.title.length < 6) continue;
      sample.push(movie);
      if (sample.length >= sampleSize) break;
    }
    const totals: BakeoffReport["conditions"] = {
      exact: { lexical: 0, tfidf: 0 },
      typo: { lexical: 0, tfidf: 0 },
      plot: { lexical: 0, tfidf: 0 },
    };
    for (const movie of sample) {
      const queries: Record<keyof typeof totals, string> = {
        exact: movie.title,
        typo: deleteChar(movie.title, 3),
        plot: plotFragment(movie),
      };
      for (const condition of Object.keys(queries) as (keyof typeof totals)[]) {
        const query = queries[condition];
        totals[condition].lexical += hit(searchLexical(query, 10), movie.id);
        totals[condition].tfidf += hit(searchTfidf(query, 10), movie.id);
      }
    }
    const size = sample.length || 1;
    for (const condition of Object.keys(totals) as (keyof typeof totals)[]) {
      totals[condition].lexical /= size;
      totals[condition].tfidf /= size;
    }
    return { sampleSize: sample.length, conditions: totals };
  };

  return {
    movies,
    movieById: (id) => byId.get(id),
    popularityOf,
    searchLexical,
    searchTfidf,
    recommendForSeed,
    recommendForProfile,
    byMethod,
    trending,
    genreRows,
    bakeoff,
  };
}

function documentText(movie: Movie): string {
  return [movie.title, movie.title, movie.title, movie.overview, movie.genres.join(" "), movie.cast.join(" ")].join(
    " ",
  );
}

function lexicalMatch(movie: Movie, query: string): { score: number; reasons: string[] } {
  const q = query.toLowerCase().replace(/\s+/g, " ").trim();
  const title = movie.title.toLowerCase();
  const reasons: string[] = [];
  let score = 0;
  if (title === q) {
    score = 100;
    reasons.push("Exact title");
  } else if (q.length >= 2 && title.startsWith(q)) {
    const strength = Math.min(1, q.length / title.length);
    score = 42 + strength * 48;
    reasons.push("Title starts with the query");
  }

  const tokens = queryTokens(query);
  const titleTokens = new Set(tokenize(movie.title));
  const titleHits = tokens.filter((token) => titleTokens.has(token));
  if (tokens.length && titleHits.length) {
    const coverage = titleHits.length / tokens.length;
    score = Math.max(score, coverage * 62 + (titleHits.length === tokens.length ? 16 : 0));
    reasons.push(
      titleHits.length === tokens.length ? "Every query word is in the title" : `${titleHits.length} title word match`,
    );
  }

  const genres = movie.genres.filter((genre) => {
    const parts = genre.toLowerCase().split(/\s+/);
    return tokens.some((token) => parts.includes(token));
  });
  if (genres.length) {
    score += genres.length * 14;
    reasons.push(`Genre: ${genres.join(", ")}`);
  }

  const cast = movie.cast.filter((person) => {
    const parts = new Set(tokenize(person));
    return tokens.some((token) => token.length > 2 && parts.has(token));
  });
  if (cast.length) {
    score += Math.min(cast.length, 3) * 12;
    reasons.push(`Cast: ${cast.slice(0, 2).join(", ")}`);
  }

  const overview = movie.overview.toLowerCase();
  if (q.length >= 8 && overview.includes(q)) {
    score += 24;
    reasons.push("That phrase is in the overview");
  } else if (tokens.length) {
    const overviewTokens = new Set(tokenize(movie.overview));
    const hits = tokens.filter((token) => token.length > 3 && overviewTokens.has(token)).length;
    if (hits) {
      score += Math.min(hits, 6) * 3;
      reasons.push("Overview shares query words");
    }
  }

  if (score < 60 && q.length >= 4 && q.length <= 60) {
    const distance = levenshtein(q, title, 2);
    if (distance <= 2) {
      score = Math.max(score, 76 - distance * 10);
      reasons.push(distance === 0 ? "Exact title" : `Title is ${distance} edit${distance === 1 ? "" : "s"} away`);
    } else {
      for (const token of tokens) {
        if (token.length < 5) continue;
        for (const titleToken of titleTokens) {
          if (Math.abs(token.length - titleToken.length) > 1) continue;
          if (levenshtein(token, titleToken, 1) === 1) {
            score = Math.max(score, 46);
            reasons.push(`Close to “${titleToken}” in the title`);
            break;
          }
        }
      }
    }
  }

  return { score, reasons: unique(reasons).slice(0, 3) };
}

function sharedGenreTokens(movie: Movie, tokens: string[]): string[] {
  return movie.genres.filter((genre) => {
    const parts = genre.toLowerCase().split(/\s+/);
    return tokens.some((token) => parts.includes(token));
  });
}

function seedReasons(
  seed: Movie,
  movie: Movie,
  movieVector: Sparse,
  seedVector: Sparse,
  parts: ScoredMovie["parts"],
  neighbors: Neighbor[] | undefined,
): string[] {
  const shared = seed.genres.filter((genre) => movie.genres.includes(genre));
  const terms = topTerms(seedVector, movieVector, 3);
  const neighbor = neighbors?.find((item) => item.id === movie.id);
  const reasons = [
    shared.length ? `Shared genres: ${shared.join(", ")}` : "",
    terms.length ? `Shared words: ${terms.join(", ")}` : "",
    neighbor ? `Simulated viewers who watched ${seed.title} also watched this (${neighbor.sim.toFixed(2)})` : "",
    parts.popularity > 0.75 ? `${formatViews(movie.views)} Wikipedia views in 2025` : "",
  ].filter(Boolean);
  return reasons.slice(0, 3);
}

function profileReasons(
  movie: Movie,
  movieVector: Sparse,
  profileVector: Sparse,
  parts: ScoredMovie["parts"],
  signals: { id: string; weight: number }[],
  byId: Map<string, Movie>,
): string[] {
  const terms = topTerms(profileVector, movieVector, 3);
  const anchors = signals
    .map((signal) => byId.get(signal.id))
    .filter((item): item is Movie => Boolean(item))
    .filter((item) => genreJaccard(item, movie) > 0)
    .slice(0, 2)
    .map((item) => item.title);
  return [
    terms.length ? `Fits words from your history: ${terms.join(", ")}` : "",
    anchors.length ? `Near titles you touched: ${anchors.join(", ")}` : "",
    parts.popularity > 0.8 ? `${formatViews(movie.views)} Wikipedia views in 2025` : "",
  ]
    .filter(Boolean)
    .slice(0, 3);
}

function profileSignals(profile: Profile): { id: string; weight: number }[] {
  const weights = new Map<string, number>();
  for (const id of profile.list) weights.set(id, Math.max(weights.get(id) ?? 0, 0.45));
  for (const id of profile.watched) weights.set(id, Math.max(weights.get(id) ?? 0, 1));
  for (const id of profile.liked) weights.set(id, Math.max(weights.get(id) ?? 0, 1.7));
  return [...weights.entries()].map(([id, weight]) => ({ id, weight }));
}

function collaborativeFromHistory(
  signals: { id: string; weight: number }[],
  neighbors: Map<string, Neighbor[]>,
): Map<string, number> {
  const scores = new Map<string, number>();
  const history = new Set(signals.map((signal) => signal.id));
  for (const signal of signals) {
    for (const neighbor of neighbors.get(signal.id) ?? []) {
      if (history.has(neighbor.id)) continue;
      scores.set(neighbor.id, (scores.get(neighbor.id) ?? 0) + neighbor.sim * signal.weight);
    }
  }
  return scores;
}

function methodWeights(method: "content" | "collaborative" | "popularity" | "hybrid", weights: Weights): Weights {
  if (method === "content") return { content: 1, collaborative: 0, popularity: 0 };
  if (method === "collaborative") return { content: 0, collaborative: 1, popularity: 0 };
  if (method === "popularity") return { content: 0, collaborative: 0, popularity: 1 };
  return weights;
}

function normalizeWeights(weights: Weights): Weights {
  const sum = weights.content + weights.collaborative + weights.popularity;
  if (sum <= 0) return { content: 0, collaborative: 0, popularity: 1 };
  return {
    content: weights.content / sum,
    collaborative: weights.collaborative / sum,
    popularity: weights.popularity / sum,
  };
}

function clamp01(value: number): number {
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

function hit(results: ScoredMovie[], id: string): number {
  return results.some((item) => item.movie.id === id) ? 1 : 0;
}

function deleteChar(title: string, index: number): string {
  const at = Math.min(Math.max(index, 1), title.length - 2);
  return title.slice(0, at) + title.slice(at + 1);
}

function plotFragment(movie: Movie): string {
  const sentences = movie.overview.split(/(?<=[.!?])\s+/);
  const source = sentences.length > 1 ? sentences[1] : movie.overview;
  const banned = new Set(tokenize(movie.title));
  const words = source.split(/\s+/).filter((word) => {
    const tokens = tokenize(word);
    return tokens.length === 0 || !tokens.every((token) => banned.has(token));
  });
  return words.slice(0, 8).join(" ");
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
