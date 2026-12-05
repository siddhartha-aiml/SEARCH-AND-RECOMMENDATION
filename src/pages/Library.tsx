import type { Engine } from "../engine/engine";
import type { Profile } from "../types";
import { MovieRow } from "../components/Row";

export function Library({
  engine,
  profile,
  onOpen,
  onClear,
}: {
  engine: Engine;
  profile: Profile;
  onOpen: (id: string) => void;
  onClear: () => void;
}) {
  const resolve = (ids: string[]) =>
    ids
      .map((id) => engine.movieById(id))
      .filter((movie): movie is NonNullable<typeof movie> => Boolean(movie))
      .reverse();
  const empty = profile.watched.length + profile.liked.length + profile.list.length === 0;

  return (
    <main className="page">
      <header className="page-intro">
        <p className="eyebrow">Your browser profile</p>
        <h1>History that feeds the ranker</h1>
        <p>
          Watches weight a title at 1, likes at 1.7, and My List at 0.45. The profile never leaves this browser.
          Clearing it returns Top picks to the cold-start popularity row.
        </p>
        <button type="button" className="btn ghost" onClick={onClear} disabled={empty}>
          Clear history
        </button>
      </header>
      {empty ? <p className="empty">Nothing saved yet. Open a title and mark it watched or liked.</p> : null}
      <MovieRow title="Watched" movies={resolve(profile.watched)} onOpen={onOpen} />
      <MovieRow title="Liked" movies={resolve(profile.liked)} onOpen={onOpen} />
      <MovieRow title="My list" movies={resolve(profile.list)} onOpen={onOpen} />
    </main>
  );
}
