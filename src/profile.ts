import { useEffect, useState } from "react";
import { EMPTY_PROFILE, type Profile } from "./types";

const KEY = "mini-netflix-profile-v1";

function readProfile(): Profile {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...EMPTY_PROFILE };
    const parsed = JSON.parse(raw) as Partial<Profile>;
    return {
      watched: Array.isArray(parsed.watched) ? parsed.watched.filter((id) => typeof id === "string") : [],
      liked: Array.isArray(parsed.liked) ? parsed.liked.filter((id) => typeof id === "string") : [],
      list: Array.isArray(parsed.list) ? parsed.list.filter((id) => typeof id === "string") : [],
    };
  } catch {
    return { ...EMPTY_PROFILE };
  }
}

export function useProfile() {
  const [profile, setProfile] = useState<Profile>(readProfile);

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(profile));
  }, [profile]);

  const toggle = (field: keyof Profile, id: string) => {
    setProfile((current) => {
      const has = current[field].includes(id);
      const next = has ? current[field].filter((item) => item !== id) : [...current[field], id];
      return { ...current, [field]: next };
    });
  };

  const clear = () => setProfile({ watched: [], liked: [], list: [] });

  return { profile, toggle, clear };
}
