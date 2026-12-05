const STOP = new Set([
  "a", "an", "the", "and", "or", "of", "to", "in", "on", "for", "with", "as",
  "by", "from", "at", "is", "it", "its", "be", "was", "were", "are", "this",
  "that", "these", "those", "his", "her", "their", "they", "he", "she", "who",
  "whom", "which", "what", "when", "where", "film", "movie", "american",
  "directed", "starring", "based", "story", "about", "into", "over", "after",
  "before", "during", "while", "than", "then", "not", "but", "have", "has",
  "had", "will", "would", "can", "could", "into", "its", "their", "from",
  "jr", "sr", "ii", "iii", "co", "stars", "star", "written", "released",
  "produced", "production", "plays", "role", "also", "young", "new", "one",
  "two", "three", "first", "second",
]);

const ALIASES: Record<string, string[]> = {
  scifi: ["science", "fiction"],
  sf: ["science", "fiction"],
  romcom: ["romance", "comedy"],
  animation: ["animated"],
  anime: ["animated"],
  biopic: ["biography"],
  "sci-fi": ["science", "fiction"],
};

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((token) => token.length >= 2 && !STOP.has(token) && !/^\d+$/.test(token));
}

export function queryTokens(text: string): string[] {
  const raw = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter(Boolean);
  const out: string[] = [];
  for (const token of raw) {
    const alias = ALIASES[token];
    if (alias) {
      out.push(...alias);
      continue;
    }
    if (token.length >= 2 && !STOP.has(token) && !/^\d+$/.test(token)) out.push(token);
  }
  return out;
}

export function levenshtein(a: string, b: string, max = 2): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, index) => index);
  let curr = new Array<number>(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= b.length; j++) {
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > max) return max + 1;
    [prev, curr] = [curr, prev];
  }
  return prev[b.length];
}

export function unique(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    if (seen.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out;
}

export function formatViews(views: number): string {
  if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1)}M`;
  if (views >= 10_000) return `${Math.round(views / 1000)}K`;
  if (views >= 1000) return `${(views / 1000).toFixed(1)}K`;
  return String(views);
}
