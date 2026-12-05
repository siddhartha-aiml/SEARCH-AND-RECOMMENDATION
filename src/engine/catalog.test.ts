import { describe, expect, it } from "vitest";
import movies from "../data/movies.json";
import { createEngine } from "./engine";
import type { Movie } from "../types";

const catalog = movies as Movie[];

describe("committed catalog", () => {
  it("holds several hundred films with posters and unique ids", () => {
    expect(catalog.length).toBeGreaterThanOrEqual(400);
    expect(new Set(catalog.map((movie) => movie.id)).size).toBe(catalog.length);
    for (const movie of catalog) {
      expect(movie.title.length).toBeGreaterThan(0);
      expect(movie.year).toBeGreaterThan(1900);
      expect(movie.genres.length).toBeGreaterThan(0);
      expect(movie.poster).toMatch(/^https:\/\/upload\.wikimedia\.org\//);
      expect(movie.overview.length).toBeGreaterThan(40);
    }
  });

  it("returns a known title from lexical search and a neighbor list from the seed", () => {
    const engine = createEngine(catalog);
    const sample = [...catalog].sort((a, b) => b.views - a.views)[0];
    expect(engine.searchLexical(sample.title, 5)[0]?.movie.id).toBe(sample.id);
    const related = engine.recommendForSeed(sample.id, { limit: 8 });
    expect(related).toHaveLength(8);
    expect(related.some((item) => item.movie.id === sample.id)).toBe(false);
  });
});
