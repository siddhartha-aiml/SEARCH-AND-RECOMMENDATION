import { useRef } from "react";
import type { Movie } from "../types";
import { Poster } from "./Poster";

export function MovieRow({
  title,
  subtitle,
  movies,
  onOpen,
}: {
  title: string;
  subtitle?: string;
  movies: Movie[];
  onOpen: (id: string) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const scrollBy = (direction: number) => {
    scroller.current?.scrollBy({ left: direction * (scroller.current.clientWidth * 0.8), behavior: "smooth" });
  };
  if (movies.length === 0) return null;
  return (
    <section className="row">
      <div className="row-head">
        <div>
          <h2>{title}</h2>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
        <div className="row-nav">
          <button type="button" aria-label={`Scroll ${title} backward`} onClick={() => scrollBy(-1)}>
            ‹
          </button>
          <button type="button" aria-label={`Scroll ${title} forward`} onClick={() => scrollBy(1)}>
            ›
          </button>
        </div>
      </div>
      <div className="row-track" ref={scroller}>
        {movies.map((movie) => (
          <button key={movie.id} type="button" className="card" onClick={() => onOpen(movie.id)}>
            <Poster movie={movie} />
            <span className="card-meta">
              <strong>{movie.title}</strong>
              <em>
                {movie.year} · {movie.genres[0]}
              </em>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
