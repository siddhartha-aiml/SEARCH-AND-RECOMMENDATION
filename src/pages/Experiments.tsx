import { useMemo, useState } from "react";
import type { Engine } from "../engine/engine";
import { intraListDiversity, jaccardIds, meanPopularity } from "../engine/metrics";
import type { BakeoffReport, Profile, ScoredMovie, Weights } from "../types";
import { DEFAULT_WEIGHTS } from "../types";
import { Poster } from "../components/Poster";

type Method = "content" | "collaborative" | "popularity" | "hybrid";

type SavedRun = {
  at: string;
  source: string;
  weights: Weights;
  diversify: boolean;
  metrics: Record<Method, { diversity: number; popularity: number; novelty: number }>;
  agreement: { contentHybrid: number; collaborativeHybrid: number; popularityHybrid: number };
};

function logKey(userId: string) {
  return `mini-netflix-experiments-v1:${userId}`;
}
const METHODS: { id: Method; title: string; copy: string }[] = [
  { id: "content", title: "Content", copy: "62% TF–IDF cosine and 38% genre overlap." },
  { id: "collaborative", title: "Item–item", copy: "Co-watch cosine on a simulated 96-viewer cohort. Top 80 neighbors." },
  { id: "popularity", title: "Popularity", copy: "Log of English Wikipedia pageviews for 2025." },
  { id: "hybrid", title: "Hybrid", copy: "Weighted sum of the three scores after each is scaled to 0–1." },
];

function readLog(userId: string): SavedRun[] {
  try {
    const raw = localStorage.getItem(logKey(userId));
    const parsed = raw ? (JSON.parse(raw) as SavedRun[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function Experiments({
  engine,
  profile,
  userId,
  onOpen,
}: {
  engine: Engine;
  profile: Profile;
  userId: string;
  onOpen: (id: string) => void;
}) {
  const [mode, setMode] = useState<"seed" | "profile">(profile.watched.length || profile.liked.length ? "profile" : "seed");
  const [seedQuery, setSeedQuery] = useState("");
  const [seedId, setSeedId] = useState(engine.trending(1)[0]?.id ?? "");
  const [weights, setWeights] = useState<Weights>(DEFAULT_WEIGHTS);
  const [diversify, setDiversify] = useState(false);
  const [hideHistory, setHideHistory] = useState(true);
  const [log, setLog] = useState<SavedRun[]>(() => readLog(userId));
  const [bakeoff, setBakeoff] = useState<BakeoffReport | null>(null);
  const [baking, setBaking] = useState(false);

  const seedHits = useMemo(() => engine.searchLexical(seedQuery, 6), [engine, seedQuery]);
  const excludeIds = hideHistory ? [...profile.watched, ...profile.liked, ...profile.list] : [];
  const source = mode === "seed" ? { seedId } : { profile };

  const columns = useMemo(() => {
    const options = { limit: 8, weights, diversify, excludeIds: mode === "seed" ? [seedId, ...excludeIds] : excludeIds };
    return Object.fromEntries(
      METHODS.map((method) => [method.id, engine.byMethod(method.id, source, options)]),
    ) as Record<Method, ScoredMovie[]>;
  }, [engine, mode, seedId, profile, weights, diversify, hideHistory]);

  const metrics = useMemo(() => summarize(columns), [columns]);
  const seed = engine.movieById(seedId);

  const save = () => {
    const run: SavedRun = {
      at: new Date().toISOString(),
      source: mode === "seed" ? `seed:${seed?.title ?? seedId}` : "profile",
      weights,
      diversify,
      metrics: metrics.perMethod,
      agreement: metrics.agreement,
    };
    const next = [run, ...log].slice(0, 30);
    setLog(next);
    localStorage.setItem(logKey(userId), JSON.stringify(next));
  };

  const download = () => {
    const blob = new Blob([JSON.stringify(log, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "mini-netflix-experiments.json";
    link.click();
    URL.revokeObjectURL(url);
  };

  const runBakeoff = () => {
    setBaking(true);
    window.setTimeout(() => {
      setBakeoff(engine.bakeoff(40));
      setBaking(false);
    }, 30);
  };

  return (
    <main className="page">
      <header className="page-intro">
        <p className="eyebrow">Recommendation experiment</p>
        <h1>Compare the rankers on the same titles</h1>
        <p>
          Item–item similarity is learned from a simulated audience, not from Netflix members. Your watches change the
          profile column and are excluded from the lists when that switch is on. They do not rebuild the similarity
          matrix. Similarity shelves on Browse use the raw hybrid. Only cold-start Top picks adds a diversity pass, unless you turn that pass on here.
        </p>
      </header>

      <section className="bench">
        <div className="controls">
          <fieldset>
            <legend>Source</legend>
            <label>
              <input type="radio" name="mode" checked={mode === "seed"} onChange={() => setMode("seed")} /> One seed title
            </label>
            <label>
              <input type="radio" name="mode" checked={mode === "profile"} onChange={() => setMode("profile")} /> My history
            </label>
          </fieldset>
          {mode === "seed" ? (
            <div className="seed-picker">
              <label htmlFor="seed-search">Find a seed</label>
              <input
                id="seed-search"
                value={seedQuery}
                placeholder="Search titles"
                onChange={(event) => setSeedQuery(event.target.value)}
              />
              {seedQuery.trim() ? (
                <ul className="seed-hits">
                  {seedHits.map((item) => (
                    <li key={item.movie.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSeedId(item.movie.id);
                          setSeedQuery("");
                        }}
                      >
                        {item.movie.title} ({item.movie.year})
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <p className="fine">Current seed: {seed ? `${seed.title} (${seed.year})` : "none"}</p>
            </div>
          ) : (
            <p className="fine">
              Using {profile.watched.length} watched, {profile.liked.length} liked, {profile.list.length} listed.
              {profile.watched.length + profile.liked.length + profile.list.length === 0
                ? " With an empty history every method falls back to popularity."
                : ""}
            </p>
          )}
          <WeightControl label="Content" value={weights.content} onChange={(content) => setWeights({ ...weights, content })} />
          <WeightControl
            label="Collaborative"
            value={weights.collaborative}
            onChange={(collaborative) => setWeights({ ...weights, collaborative })}
          />
          <WeightControl
            label="Popularity"
            value={weights.popularity}
            onChange={(popularity) => setWeights({ ...weights, popularity })}
          />
          <label className="check">
            <input type="checkbox" checked={diversify} onChange={(event) => setDiversify(event.target.checked)} />
            Diversify with genre MMR (λ = 0.72)
          </label>
          <label className="check">
            <input type="checkbox" checked={hideHistory} onChange={(event) => setHideHistory(event.target.checked)} />
            Hide titles already in my history
          </label>
          <div className="hero-actions">
            <button type="button" className="btn solid" onClick={save}>
              Save this run
            </button>
            <button type="button" className="btn ghost" onClick={() => setWeights(DEFAULT_WEIGHTS)}>
              Reset weights
            </button>
          </div>
        </div>
        <div className="metric-grid" aria-label="Run metrics">
          {METHODS.map((method) => (
            <article key={method.id}>
              <h3>{method.title}</h3>
              <p>Diversity {metrics.perMethod[method.id].diversity.toFixed(2)}</p>
              <p>Popularity {metrics.perMethod[method.id].popularity.toFixed(2)}</p>
              <p>Novelty {metrics.perMethod[method.id].novelty.toFixed(2)}</p>
            </article>
          ))}
          <article>
            <h3>Agreement with hybrid</h3>
            <p>Content {metrics.agreement.contentHybrid.toFixed(2)}</p>
            <p>Item–item {metrics.agreement.collaborativeHybrid.toFixed(2)}</p>
            <p>Popularity {metrics.agreement.popularityHybrid.toFixed(2)}</p>
          </article>
        </div>
      </section>

      <div className="method-grid">
        {METHODS.map((method) => (
          <section key={method.id} className="method-col">
            <header>
              <h2>{method.title}</h2>
              <p>{method.copy}</p>
            </header>
            <ol>
              {columns[method.id].map((item) => (
                <li key={item.movie.id}>
                  <button type="button" onClick={() => onOpen(item.movie.id)}>
                    <Poster movie={item.movie} />
                    <span>
                      <strong>{item.movie.title}</strong>
                      <small>
                        {item.score.toFixed(2)} · c {item.parts.content.toFixed(2)} · i {item.parts.collaborative.toFixed(2)} · p{" "}
                        {item.parts.popularity.toFixed(2)}
                      </small>
                      <small>{item.reasons[0] ?? item.movie.genres.join(", ")}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>

      <section className="page-intro bakeoff">
        <h2>Retrieval bake-off</h2>
        <p>
          Forty catalog titles are held out as questions. Exact uses the title. Typo deletes the fourth character.
          Plot uses eight words from the second sentence, with the title words removed. The score is recall at 10:
          how often the source title is in the top 10.
        </p>
        <button type="button" className="btn solid" onClick={runBakeoff} disabled={baking}>
          {baking ? "Running…" : "Run bake-off"}
        </button>
        {bakeoff ? (
          <table>
            <thead>
              <tr>
                <th>Condition</th>
                <th>Lexical recall@10</th>
                <th>TF–IDF recall@10</th>
                <th>n</th>
              </tr>
            </thead>
            <tbody>
              {(["exact", "typo", "plot"] as const).map((condition) => (
                <tr key={condition}>
                  <td>{condition}</td>
                  <td>{(bakeoff.conditions[condition].lexical * 100).toFixed(0)}%</td>
                  <td>{(bakeoff.conditions[condition].tfidf * 100).toFixed(0)}%</td>
                  <td>{bakeoff.sampleSize}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </section>

      <section className="page-intro">
        <div className="row-head">
          <h2>Saved runs</h2>
          <button type="button" className="btn ghost" onClick={download} disabled={log.length === 0}>
            Download JSON
          </button>
        </div>
        {log.length === 0 ? <p className="empty">No runs saved in this browser yet.</p> : null}
        <ul className="run-log">
          {log.map((run, index) => (
            <li key={`${run.at}-${index}`}>
              <strong>{run.source}</strong>
              <span>
                {new Date(run.at).toLocaleString()} · weights c {run.weights.content.toFixed(2)} / i{" "}
                {run.weights.collaborative.toFixed(2)} / p {run.weights.popularity.toFixed(2)}
                {run.diversify ? " · MMR" : ""}
              </span>
              <span>
                Hybrid diversity {run.metrics.hybrid.diversity.toFixed(2)}, novelty {run.metrics.hybrid.novelty.toFixed(2)}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

function WeightControl({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <label className="slider">
      <span>
        {label} <strong>{value.toFixed(2)}</strong>
      </span>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function summarize(columns: Record<Method, ScoredMovie[]>) {
  const perMethod = Object.fromEntries(
    (Object.keys(columns) as Method[]).map((method) => {
      const items = columns[method];
      const popularity = meanPopularity(items);
      return [method, { diversity: intraListDiversity(items.map((item) => item.movie)), popularity, novelty: 1 - popularity }];
    }),
  ) as SavedRun["metrics"];
  return {
    perMethod,
    agreement: {
      contentHybrid: jaccardIds(columns.content, columns.hybrid),
      collaborativeHybrid: jaccardIds(columns.collaborative, columns.hybrid),
      popularityHybrid: jaccardIds(columns.popularity, columns.hybrid),
    },
  };
}
