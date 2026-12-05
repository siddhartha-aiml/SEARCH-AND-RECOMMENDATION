import { useEffect } from "react";
import type { Engine } from "../engine/engine";
import { formatViews } from "../engine/text";
import type { Profile } from "../types";
import { DEFAULT_WEIGHTS } from "../types";
import { Poster } from "./Poster";

export function MovieModal({
  engine,
  movieId,
  profile,
  onToggle,
  onOpen,
  onClose,
}: {
  engine: Engine;
  movieId: string;
  profile: Profile;
  onToggle: (field: keyof Profile, id: string) => void;
  onOpen: (id: string) => void;
  onClose: () => void;
}) {
  const movie = engine.movieById(movieId);
  const related = movie
    ? engine.recommendForSeed(movie.id, {
        limit: 8,
        weights: DEFAULT_WEIGHTS,
        diversify: false,
        excludeIds: profile.watched,
      })
    : [];

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!movie) return null;
  const watched = profile.watched.includes(movie.id);
  const liked = profile.liked.includes(movie.id);
  const listed = profile.list.includes(movie.id);

  return (
    <div className="modal-back" role="presentation" onClick={onClose}>
      <article
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="movie-title"
        onClick={(event) => event.stopPropagation()}
      >
        <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
          ×
        </button>
        <div className="modal-hero">
          <Poster movie={movie} />
          <div>
            <p className="eyebrow">
              {movie.year} · {formatViews(movie.views)} Wikipedia views in 2025
            </p>
            <h2 id="movie-title">{movie.title}</h2>
            <p className="genres">{movie.genres.join(" · ")}</p>
            <p className="overview">{movie.overview}</p>
            {movie.cast.length ? <p className="cast">Cast: {movie.cast.join(", ")}</p> : null}
            <div className="hero-actions">
              <button type="button" className={watched ? "btn solid on" : "btn solid"} onClick={() => onToggle("watched", movie.id)}>
                {watched ? "Watched" : "Mark watched"}
              </button>
              <button type="button" className={liked ? "btn ghost on" : "btn ghost"} onClick={() => onToggle("liked", movie.id)}>
                {liked ? "Liked" : "Like"}
              </button>
              <button type="button" className={listed ? "btn ghost on" : "btn ghost"} onClick={() => onToggle("list", movie.id)}>
                {listed ? "In my list" : "My list"}
              </button>
              <a className="btn ghost" href={movie.wiki} target="_blank" rel="noreferrer">
                Wikipedia
              </a>
            </div>
            <p className="fine">
              Marking a title watched or liked updates the profile recommender in this browser. Nothing is streamed.
            </p>
          </div>
        </div>
        <div className="related">
          <h3>More like this</h3>
          <p className="fine">Hybrid of content, simulated item-item similarity, and Wikipedia attention.</p>
          <div className="related-grid">
            {related.map((item) => (
              <button key={item.movie.id} type="button" className="related-card" onClick={() => onOpen(item.movie.id)}>
                <Poster movie={item.movie} />
                <span>
                  <strong>{item.movie.title}</strong>
                  <em>{item.reasons[0] ?? item.movie.genres.join(", ")}</em>
                </span>
              </button>
            ))}
          </div>
        </div>
      </article>
    </div>
  );
}
