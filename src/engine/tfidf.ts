import { tokenize } from "./text";

export type Sparse = Map<string, number>;

export function buildTfidf(docs: string[]): { vectors: Sparse[]; idf: Map<string, number> } {
  const dfs = new Map<string, number>();
  const counts = docs.map((doc) => {
    const tf = new Map<string, number>();
    for (const token of tokenize(doc)) tf.set(token, (tf.get(token) ?? 0) + 1);
    for (const token of tf.keys()) dfs.set(token, (dfs.get(token) ?? 0) + 1);
    return tf;
  });
  const total = docs.length;
  const idf = new Map<string, number>();
  for (const [token, df] of dfs) idf.set(token, Math.log((total + 1) / (df + 1)) + 1);

  const vectors = counts.map((tf) => l2(weightCounts(tf, idf)));
  return { vectors, idf };
}

export function vectorForTokens(tokens: string[], idf: Map<string, number>): Sparse {
  const tf = new Map<string, number>();
  for (const token of tokens) {
    if (!idf.has(token)) continue;
    tf.set(token, (tf.get(token) ?? 0) + 1);
  }
  return l2(weightCounts(tf, idf));
}

export function cosine(left: Sparse, right: Sparse): number {
  const [small, large] = left.size <= right.size ? [left, right] : [right, left];
  let dot = 0;
  for (const [token, weight] of small) {
    const other = large.get(token);
    if (other) dot += weight * other;
  }
  return dot;
}

export function topTerms(query: Sparse, doc: Sparse, limit = 4): string[] {
  const ranked: { token: string; value: number }[] = [];
  for (const [token, weight] of query) {
    const other = doc.get(token);
    if (other) ranked.push({ token, value: weight * other });
  }
  ranked.sort((a, b) => b.value - a.value);
  return ranked.slice(0, limit).map((item) => item.token);
}

export function averageVectors(rows: { vector: Sparse; weight: number }[]): Sparse {
  const acc = new Map<string, number>();
  for (const row of rows) {
    for (const [token, value] of row.vector) {
      acc.set(token, (acc.get(token) ?? 0) + value * row.weight);
    }
  }
  return l2(acc);
}

function weightCounts(tf: Map<string, number>, idf: Map<string, number>): Sparse {
  const vec: Sparse = new Map();
  for (const [token, count] of tf) {
    const weight = (1 + Math.log(count)) * (idf.get(token) ?? 0);
    if (weight > 0) vec.set(token, weight);
  }
  return vec;
}

function l2(vec: Sparse): Sparse {
  let norm = 0;
  for (const value of vec.values()) norm += value * value;
  norm = Math.sqrt(norm);
  if (norm === 0) return vec;
  for (const [token, value] of vec) vec.set(token, value / norm);
  return vec;
}
