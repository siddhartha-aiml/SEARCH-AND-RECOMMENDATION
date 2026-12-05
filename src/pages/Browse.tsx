import type { Engine } from "../engine/engine";
import { formatViews } from "../engine/text";
import type { Profile } from "../types";
import { DEFAULT_WEIGHTS } from "../types";
import { Poster } from "../components/Poster";
import { MovieRow } from "../components/Row";

export function Browse({
  engine,
  profile,
  onOpen,
  onToggle,
}: {
  engine: Engine;
  profile: Profile;
  onOpen: (id: string) => void;
  onToggle: (field: keyof Profile, id: string) => void;
}) {
  const featured = engine.trending(8)[0];
  const becauseId = profile.watched[profile.watched.length - 1] ?? profile.liked[profile.liked.length - 1];
  const because = becauseId ? engine.movieById(becauseId) : undefined;
  const exclude = [...profile.watched, ...profile.liked];
  const picks = engine.recommendForProfile(profile, {
    limit: 18,
    weights: DEFAULT_WEIGHTS,
    diversify: exclude.length === 0,
    excludeIds: exclude,
  });
  const becauseRow = because
    ? engine.recommendForSeed(because.id, {
        limit: 18,
        weights: DEFAULT_WEIGHTS,
        diversify: false,
        excludeIds: exclude,
      })
    : [];
  const history = profile.watched
    .map((id) => engine.movieById(id))
    .filter((movie): movie is NonNullable<typeof movie> => Boolean(movie))
    .reverse();

  if (!featured) return null;

  return (
    <main>
      <section className="hero">
        <Poster movie={featured} className="hero-bg" />
        <div className="hero-shade" />
        <div className="hero-copy">
          <p className="eyebrow">Trending in this catalog · {formatViews(featured.views)} Wikipedia views in 2025</p>
          <h1>{featured.title}</h1>
          <p className="meta">
            {featured.year} · {featured.genres.join(" · ")}
          </p>
          <p className="overview">{featured.overview}</p>
          <div className="hero-actions">
            <button type="button" className="btn solid" onClick={() => onToggle("watched", featured.id)}>
              {profile.watched.includes(featured.id) ? "Watched" : "Mark watched"}
            </button>
            <button type="button" className="btn ghost" onClick={() => onOpen(featured.id)}>
              Details
            </button>
          </div>
        </div>
      </section>
      <MovieRow
        title="Top picks for you"
        subtitle={
          exclude.length
            ? "Hybrid ranker using your watches, likes, and list."
            : "Cold start: Wikipedia attention, spread across genres, until you mark something watched."
        }
        movies={picks.map((item) => item.movie)}
        onOpen={onOpen}
      />
      {because ? (
        <MovieRow
          title={`Because you watched ${because.title}`}
          subtitle="Raw hybrid: plot text, genre overlap, simulated co-watching, and a little popularity."
          movies={becauseRow.map((item) => item.movie)}
          onOpen={onOpen}
        />
      ) : null}
      {history.length ? <MovieRow title="Watched" movies={history} onOpen={onOpen} /> : null}
      <MovieRow
        title="Trending now"
        subtitle="Ranked by English Wikipedia pageviews during 2025."
        movies={engine.trending(18)}
        onOpen={onOpen}
      />
      {engine.genreRows().map((row) => (
        <MovieRow key={row.genre} title={row.genre} movies={row.movies} onOpen={onOpen} />
      ))}
    </main>
  );
}
