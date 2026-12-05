import { useEffect, useRef, useState } from "react";
import movies from "./data/movies.json";
import { ACCOUNTS, starterProfile } from "./accounts";
import { EMPTY_PROFILE, type Movie, type Profile } from "./types";

const catalog = movies as Movie[];

function storageKey(userId: string) {
  return `mini-netflix-profile-v2:${userId}`;
}

function parseProfile(raw: string | null, userId: string): Profile {
  if (!raw) return seedFor(userId);
  try {
    const parsed = JSON.parse(raw) as Partial<Profile>;
    return {
      watched: strings(parsed.watched),
      liked: strings(parsed.liked),
      list: strings(parsed.list),
    };
  } catch {
    return seedFor(userId);
  }
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
}

function seedFor(userId: string): Profile {
  const account = ACCOUNTS.find((item) => item.id === userId);
  return account ? starterProfile(account, catalog) : { ...EMPTY_PROFILE };
}

export function useProfile(userId: string) {
  const [profile, setProfile] = useState<Profile>(() => parseProfile(localStorage.getItem(storageKey(userId)), userId));
  const activeUser = useRef(userId);

  if (activeUser.current !== userId) {
    activeUser.current = userId;
    setProfile(parseProfile(localStorage.getItem(storageKey(userId)), userId));
  }

  useEffect(() => {
    const key = storageKey(userId);
    if (!localStorage.getItem(key)) {
      localStorage.setItem(key, JSON.stringify(seedFor(userId)));
    }
  }, [userId]);

  const write = (next: Profile) => {
    localStorage.setItem(storageKey(userId), JSON.stringify(next));
    setProfile(next);
  };

  const toggle = (field: keyof Profile, id: string) => {
    const has = profile[field].includes(id);
    const nextField = has ? profile[field].filter((item) => item !== id) : [...profile[field], id];
    write({ ...profile, [field]: nextField });
  };

  const clear = () => write({ watched: [], liked: [], list: [] });
  const restore = () => write(seedFor(userId));

  return { profile, toggle, clear, restore };
}
