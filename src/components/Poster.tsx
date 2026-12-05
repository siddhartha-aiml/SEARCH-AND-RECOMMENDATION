import { useState } from "react";
import type { Movie } from "../types";

export function Poster({ movie, className }: { movie: Movie; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className={`poster fallback ${className ?? ""}`} role="img" aria-label={movie.title}>
        <span>{movie.title}</span>
      </div>
    );
  }
  return (
    <img
      className={`poster ${className ?? ""}`}
      src={movie.poster}
      alt={movie.title}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}
