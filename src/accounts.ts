import type { Movie, Profile } from "./types";

export type Account = {
  id: string;
  name: string;
  username: string;
  password: string;
  taste: string;
  genres: string[];
};

/** Shared password for the local demo accounts. This is not a production login. */
export const DEMO_PASSWORD = "demo";

export const ACCOUNTS: Account[] = [
  {
    id: "ava",
    name: "Ava Chen",
    username: "ava",
    password: DEMO_PASSWORD,
    taste: "Science fiction and thrillers",
    genres: ["Science Fiction", "Thriller"],
  },
  {
    id: "marcus",
    name: "Marcus Hale",
    username: "marcus",
    password: DEMO_PASSWORD,
    taste: "Action and war",
    genres: ["Action", "War"],
  },
  {
    id: "priya",
    name: "Priya Shah",
    username: "priya",
    password: DEMO_PASSWORD,
    taste: "Romance and comedy",
    genres: ["Romance", "Comedy"],
  },
  {
    id: "jonah",
    name: "Jonah Ellis",
    username: "jonah",
    password: DEMO_PASSWORD,
    taste: "Horror and mystery",
    genres: ["Horror", "Mystery"],
  },
  {
    id: "lila",
    name: "Lila Ortega",
    username: "lila",
    password: DEMO_PASSWORD,
    taste: "Animation, family, and fantasy",
    genres: ["Animated", "Family", "Fantasy"],
  },
];

const SESSION_KEY = "mini-netflix-session-v1";

export function authenticate(username: string, password: string): Account | null {
  const key = username.trim().toLowerCase();
  const account = ACCOUNTS.find((item) => item.username === key);
  if (!account || account.password !== password) return null;
  return account;
}

export function readSession(): Account | null {
  try {
    const id = localStorage.getItem(SESSION_KEY);
    return ACCOUNTS.find((account) => account.id === id) ?? null;
  } catch {
    return null;
  }
}

export function writeSession(account: Account | null) {
  if (!account) {
    localStorage.removeItem(SESSION_KEY);
    return;
  }
  localStorage.setItem(SESSION_KEY, account.id);
}

/** Most-viewed films in this account's genres, split into watched, liked, and list. */
export function starterProfile(account: Account, movies: Movie[]): Profile {
  const ranked = movies
    .filter((movie) => movie.genres.some((genre) => account.genres.includes(genre)))
    .sort((left, right) => right.views - left.views || left.title.localeCompare(right.title));
  return {
    watched: ranked.slice(0, 8).map((movie) => movie.id),
    liked: ranked.slice(0, 4).map((movie) => movie.id),
    list: ranked.slice(8, 11).map((movie) => movie.id),
  };
}
