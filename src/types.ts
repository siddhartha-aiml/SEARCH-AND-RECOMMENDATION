export type Movie = {
  id: string;
  title: string;
  year: number;
  genres: string[];
  cast: string[];
  overview: string;
  poster: string;
  wiki: string;
  views: number;
};

export type Weights = {
  content: number;
  collaborative: number;
  popularity: number;
};

export type ScoreParts = {
  content: number;
  collaborative: number;
  popularity: number;
};

export type ScoredMovie = {
  movie: Movie;
  score: number;
  parts: ScoreParts;
  reasons: string[];
};

export type Profile = {
  watched: string[];
  liked: string[];
  list: string[];
};

export type RecommendOptions = {
  limit?: number;
  weights?: Weights;
  diversify?: boolean;
  excludeIds?: string[];
};

export type BakeoffCondition = "exact" | "typo" | "plot";

export type BakeoffReport = {
  sampleSize: number;
  conditions: Record<BakeoffCondition, { lexical: number; tfidf: number }>;
};

export const DEFAULT_WEIGHTS: Weights = {
  content: 0.5,
  collaborative: 0.35,
  popularity: 0.15,
};

export const EMPTY_PROFILE: Profile = {
  watched: [],
  liked: [],
  list: [],
};
