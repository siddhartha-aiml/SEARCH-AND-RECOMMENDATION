import { describe, expect, it } from "vitest";
import { buildItemNeighbors } from "./collaborative";
import { createEngine } from "./engine";
import { genreJaccard, intraListDiversity, jaccardIds } from "./metrics";
import { levenshtein } from "./text";
import { buildTfidf, cosine } from "./tfidf";
import type { Movie } from "../types";

function movie(partial: Partial<Movie> & Pick<Movie, "id" | "title">): Movie {
  return {
    year: 2010,
    genres: ["Drama"],
    cast: ["Ada Lovelace"],
    overview: `${partial.title} is a feature about a careful experiment and an unexpected result.`,
    poster: "https://example.test/poster.jpg",
    wiki: "https://example.test/wiki",
    views: 1000,
    ...partial,
  };
}

describe("text and tf-idf", () => {
  it("counts a one-character typo as distance 1", () => {
    expect(levenshtein("inception", "incepton")).toBe(1);
    expect(levenshtein("inception", "completely")).toBeGreaterThan(2);
  });

  it("gives identical documents cosine 1", () => {
    const { vectors } = buildTfidf([
      "lighthouse keeper mystery storm",
      "lighthouse keeper mystery storm",
      "orbital ballet comedy wedding",
    ]);
    expect(cosine(vectors[0], vectors[1])).toBeCloseTo(1, 5);
    expect(cosine(vectors[0], vectors[2])).toBeLessThan(cosine(vectors[0], vectors[1]));
  });
});

describe("search and recommendation", () => {
  const catalog: Movie[] = [
    movie({
      id: "inception-2010",
      title: "Inception",
      year: 2010,
      genres: ["Science Fiction", "Thriller"],
      cast: ["Leonardo DiCaprio"],
      overview:
        "A thief enters dreams within dreams to plant an idea. The team builds a layered heist inside a sleeping mind.",
      views: 900000,
    }),
    movie({
      id: "arrival-2016",
      title: "Arrival",
      year: 2016,
      genres: ["Science Fiction", "Drama"],
      cast: ["Amy Adams"],
      overview:
        "A linguist decodes an alien language as spacecraft hover over the earth. Time and memory fold around the translation.",
      views: 400000,
    }),
    movie({
      id: "zork-one",
      title: "Zork Lantern",
      genres: ["Zork"],
      overview: "A lantern festival in the zork caves unites rival guilds around a single glowing map.",
      views: 50,
    }),
    movie({
      id: "zork-two",
      title: "Zork River",
      genres: ["Zork"],
      overview: "River pilots in the zork caves race a glowing map through flooded guild halls.",
      views: 40,
    }),
    movie({
      id: "zork-three",
      title: "Zork Market",
      genres: ["Zork"],
      overview: "Market clerks in the zork caves trade a glowing map before the guild bells ring.",
      views: 30,
    }),
    movie({
      id: "zork-four",
      title: "Zork Bridge",
      genres: ["Zork"],
      overview: "Bridge wardens in the zork caves guard a glowing map from a rival guild.",
      views: 20,
    }),
    movie({
      id: "quilt",
      title: "Quilt Census",
      genres: ["Other"],
      overview: "Census takers count quilts in a quiet county and argue about thread colors.",
      views: 10,
    }),
    movie({
      id: "kettle",
      title: "Kettle Ordinance",
      genres: ["Other"],
      overview: "A town passes an ordinance about kettles and nobody agrees on the whistle.",
      views: 5,
    }),
  ];

  const engine = createEngine(catalog);

  it("ranks an exact title first and recovers a one-character typo", () => {
    expect(engine.searchLexical("Inception")[0]?.movie.id).toBe("inception-2010");
    expect(engine.searchLexical("Incepton").some((item) => item.movie.id === "inception-2010")).toBe(true);
  });

  it("finds a film from a plot phrase with tf-idf", () => {
    const results = engine.searchTfidf("linguist decodes alien language");
    expect(results[0]?.movie.id).toBe("arrival-2016");
  });

  it("keeps collaborative neighbors inside the rare genre", () => {
    const neighbors = buildItemNeighbors(catalog);
    const top = neighbors.get("zork-one")?.[0]?.id;
    expect(top).toMatch(/^zork-/);
  });

  it("follows popularity when that is the only weight", () => {
    const ranked = engine.recommendForSeed("arrival-2016", {
      weights: { content: 0, collaborative: 0, popularity: 1 },
      limit: 3,
    });
    expect(ranked.map((item) => item.movie.id)).toEqual(["inception-2010", "zork-one", "zork-two"]);
  });

  it("moves profile recommendations toward a liked title", () => {
    const ranked = engine.recommendForProfile(
      { watched: [], liked: ["inception-2010"], list: [] },
      { weights: { content: 1, collaborative: 0, popularity: 0 }, limit: 3 },
    );
    expect(ranked[0]?.movie.id).toBe("arrival-2016");
  });

  it("reports higher diversity for mixed genres than for a single genre", () => {
    const mixed = intraListDiversity([catalog[0], catalog[6]]);
    const same = intraListDiversity([catalog[2], catalog[3]]);
    expect(same).toBe(0);
    expect(mixed).toBeGreaterThan(same);
    expect(genreJaccard(catalog[2], catalog[3])).toBe(1);
    expect(jaccardIds(
      [{ movie: catalog[0], score: 1, parts: { content: 1, collaborative: 0, popularity: 0 }, reasons: [] }],
      [{ movie: catalog[1], score: 1, parts: { content: 1, collaborative: 0, popularity: 0 }, reasons: [] }],
    )).toBe(0);
  });
});
