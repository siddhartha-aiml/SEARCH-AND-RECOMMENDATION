import { describe, expect, it } from "vitest";
import movies from "./data/movies.json";
import { ACCOUNTS, authenticate, starterProfile } from "./accounts";
import type { Movie } from "./types";

const catalog = movies as Movie[];

describe("demo accounts", () => {
  it("ships five local accounts that share the demo password", () => {
    expect(ACCOUNTS).toHaveLength(5);
    expect(new Set(ACCOUNTS.map((account) => account.username)).size).toBe(5);
    expect(authenticate("ava", "demo")?.id).toBe("ava");
    expect(authenticate("Ava", "demo")?.name).toBe("Ava Chen");
    expect(authenticate("ava", "nope")).toBeNull();
    expect(authenticate("nobody", "demo")).toBeNull();
  });

  it("gives each account a different starter history in their genres", () => {
    const profiles = ACCOUNTS.map((account) => starterProfile(account, catalog));
    for (const profile of profiles) {
      expect(profile.watched.length).toBeGreaterThanOrEqual(4);
      expect(profile.liked.every((id) => profile.watched.includes(id))).toBe(true);
      expect(profile.list.length).toBeGreaterThan(0);
    }
    const signatures = profiles.map((profile) => profile.watched.join(","));
    expect(new Set(signatures).size).toBe(ACCOUNTS.length);
    const ava = starterProfile(ACCOUNTS[0], catalog);
    const avaMovies = ava.watched.map((id) => catalog.find((movie) => movie.id === id));
    expect(avaMovies.every((movie) => movie && movie.genres.some((genre) => ACCOUNTS[0].genres.includes(genre)))).toBe(
      true,
    );
  });
});
