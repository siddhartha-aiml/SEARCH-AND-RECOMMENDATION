import { useEffect, useMemo, useRef, useState } from "react";
import type { Engine } from "../engine/engine";
import type { ScoredMovie } from "../types";
import { Poster } from "../components/Poster";

export function SearchPage({
  engine,
  initialQuery,
  onQuery,
  onOpen,
}: {
  engine: Engine;
  initialQuery: string;
  onQuery: (query: string) => void;
  onOpen: (id: string) => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const echoed = useRef(initialQuery);
  useEffect(() => {
    if (initialQuery !== echoed.current) {
      echoed.current = initialQuery;
      setQuery(initialQuery);
    }
  }, [initialQuery]);
  const lexical = useMemo(() => engine.searchLexical(query, 12), [engine, query]);
  const tfidf = useMemo(() => engine.searchTfidf(query, 12), [engine, query]);

  const update = (value: string) => {
    echoed.current = value;
    setQuery(value);
    onQuery(value);
  };

  return (
    <main className="page">
      <header className="page-intro">
        <p className="eyebrow">Search experiment</p>
        <h1>Two retrievers, one query</h1>
        <p>
          Lexical search scores titles, casts, genres, and typos. TF–IDF scores the same query against overviews,
          titles, genres, and casts as weighted word vectors. Neither method calls a remote model.
        </p>
      </header>
      <form
        className="search-form"
        onSubmit={(event) => {
          event.preventDefault();
          update(query);
        }}
      >
        <label htmlFor="catalog-search">Search the catalog</label>
        <input
          id="catalog-search"
          value={query}
          autoFocus
          placeholder="Try a title, a person, a genre, or a plot phrase"
          onChange={(event) => update(event.target.value)}
        />
      </form>
      {!query.trim() ? (
        <p className="empty">Type a query to compare the two result lists.</p>
      ) : (
        <div className="compare">
          <ResultColumn title="Lexical" hint="Exact, prefix, tokens, cast, genre, edit distance" items={lexical} onOpen={onOpen} />
          <ResultColumn title="TF–IDF" hint="Cosine similarity over the catalog text" items={tfidf} onOpen={onOpen} />
        </div>
      )}
    </main>
  );
}

function ResultColumn({
  title,
  hint,
  items,
  onOpen,
}: {
  title: string;
  hint: string;
  items: ScoredMovie[];
  onOpen: (id: string) => void;
}) {
  return (
    <section className="compare-col">
      <header>
        <h2>{title}</h2>
        <p>{hint}</p>
      </header>
      {items.length === 0 ? <p className="empty">No matches.</p> : null}
      <ol>
        {items.map((item) => (
          <li key={item.movie.id}>
            <button type="button" onClick={() => onOpen(item.movie.id)}>
              <Poster movie={item.movie} />
              <span>
                <strong>
                  {item.movie.title} <em>{item.movie.year}</em>
                </strong>
                <small>score {item.score.toFixed(2)}</small>
                <small>{item.reasons.join(" · ")}</small>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
