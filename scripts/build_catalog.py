#!/usr/bin/env python3
"""Build a few hundred movie records for the Mini Netflix lab.

Source metadata: the MIT-licensed Wikipedia movie dump from
https://github.com/servant-42/wikipedia-movie-data (movies.json).

Posters stay on Wikimedia Commons. This script rewrites each file to a
330px thumbnail URL and keeps the record only if that image actually
downloads. Popularity is English Wikipedia human pageviews for 2025,
not box office and not a streaming chart.

The full dump is downloaded to a temp file and is not committed.
"""

from __future__ import annotations

import json
import re
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

DUMP_URL = (
    "https://raw.githubusercontent.com/servant-42/wikipedia-movie-data/master/movies.json"
)
PAGEVIEW_TMPL = (
    "https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/"
    "en.wikipedia.org/all-access/user/{title}/monthly/20250101/20251201"
)
UA = (
    "MiniNetflixLearning/1.0 "
    "(https://github.com/siddhartha-aiml/SEARCH-AND-RECOMMENDATION; educational lab)"
)
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "src" / "data" / "movies.json"
CACHE = ROOT / "scripts" / ".pageview-cache.json"

# Row quotas. The rarest matching genre claims the movie so large buckets
# such as Drama do not absorb every title.
QUOTA = {
    "Drama": 55,
    "Comedy": 50,
    "Action": 45,
    "Horror": 40,
    "Thriller": 36,
    "Romance": 32,
    "Science Fiction": 32,
    "Adventure": 30,
    "Crime": 28,
    "Animated": 26,
    "Fantasy": 24,
    "Mystery": 22,
    "Family": 18,
    "War": 16,
    "Documentary": 16,
    "Biography": 14,
    "Musical": 12,
    "Western": 12,
    "Sports": 10,
    "Supernatural": 10,
    "History": 10,
}

GENRE_MAP = {
    "Animation": "Animated",
    "Sci-Fi": "Science Fiction",
    "Science-Fiction": "Science Fiction",
    "Superhero": "Action",
    "Romantic Comedy": "Romance",
    "Romcom": "Romance",
    "Film Noir": "Crime",
    "Noir": "Crime",
    "Historical": "History",
    "Biopic": "Biography",
    "Sport": "Sports",
    "Sports": "Sports",
}

BANNED = {
    "adult",
    "erotic",
    "pornographic",
    "sex",
    "softcore",
    "hardcore",
    "exploitation",
}


def fetch_bytes(url: str, timeout: int = 60) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as response:
        return response.read()


def load_dump() -> list[dict]:
    cache = Path("/tmp/wikipedia-movies.json")
    if cache.exists() and cache.stat().st_size > 1_000_000:
        raw = cache.read_bytes()
    else:
        print("downloading movie dump...", flush=True)
        raw = fetch_bytes(DUMP_URL, timeout=120)
        cache.write_bytes(raw)
    data = json.loads(raw)
    if not isinstance(data, list):
        raise SystemExit("unexpected dump shape")
    return data


def normalize_genres(raw: list[str]) -> list[str]:
    seen: list[str] = []
    for genre in raw:
        name = GENRE_MAP.get(genre, genre)
        if name in QUOTA and name not in seen:
            seen.append(name)
    return seen


def usable(movie: dict) -> bool:
    if not movie.get("thumbnail") or not movie.get("href") or not movie.get("extract"):
        return False
    year = movie.get("year") or 0
    if not isinstance(year, int) or year < 1995 or year > 2024:
        return False
    title = str(movie.get("title") or "").strip()
    if len(title) < 2 or title.lower().startswith("list of"):
        return False
    raw_genres = [str(g) for g in (movie.get("genres") or [])]
    if any(g.lower() in BANNED for g in raw_genres):
        return False
    if not normalize_genres(raw_genres):
        return False
    extract = str(movie["extract"]).strip()
    if len(extract) < 220 or "may refer to" in extract.lower():
        return False
    width = movie.get("thumbnail_width") or 0
    if isinstance(width, int) and 0 < width < 140:
        return False
    return True


def poster_url(url: str) -> str | None:
    url = url.split("?")[0]
    if "/thumb/" in url:
        return re.sub(r"/\d+px-", "/330px-", url, count=1)
    match = re.match(
        r"(https://upload\.wikimedia\.org/wikipedia/)([^/]+)/(.+)/([^/]+)$",
        url,
    )
    if not match:
        return None
    prefix, lang, rest, filename = match.groups()
    thumb_name = (
        f"330px-{filename}.png" if filename.lower().endswith(".svg") else f"330px-{filename}"
    )
    return f"{prefix}{lang}/thumb/{rest}/{filename}/{thumb_name}"


def slugify(title: str, year: int) -> str:
    stem = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
    return f"{stem}-{year}"


def trim_overview(text: str) -> str:
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) <= 720:
        return text
    cut = text[:720]
    stop = max(cut.rfind(". "), cut.rfind("! "), cut.rfind("? "))
    if stop > 400:
        return cut[: stop + 1]
    return cut.rstrip() + "…"


def heuristic(movie: dict) -> float:
    cast = movie.get("cast") or []
    extract = movie.get("extract") or ""
    year = movie.get("year") or 1995
    return len(cast) * 2.2 + min(len(extract), 1600) / 70 + max(0, year - 1995) * 0.12


CACHE_LOCK = threading.Lock()


def pageviews(href: str, cache: dict[str, int]) -> int:
    with CACHE_LOCK:
        if href in cache:
            return cache[href]
    title = urllib.parse.unquote(href)
    url = PAGEVIEW_TMPL.format(title=urllib.parse.quote(title, safe=""))
    delay = 0.4
    total = 0
    for _ in range(4):
        try:
            payload = json.loads(fetch_bytes(url, timeout=25))
            total = sum(int(item.get("views") or 0) for item in payload.get("items") or [])
            break
        except urllib.error.HTTPError as error:
            if error.code == 404:
                total = 0
                break
            if error.code == 429:
                time.sleep(delay)
                delay *= 2
                continue
            total = 0
            break
        except Exception:
            time.sleep(delay)
            delay *= 2
    else:
        total = 0
    with CACHE_LOCK:
        cache[href] = total
    return total


IMAGE_LOCK = threading.Lock()
IMAGE_NEXT = [0.0]


def image_ok(url: str) -> bool:
    for attempt in range(6):
        with IMAGE_LOCK:
            pause = IMAGE_NEXT[0] - time.time()
            if pause > 0:
                time.sleep(pause)
            IMAGE_NEXT[0] = time.time() + 0.4
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "image/*"})
        try:
            with urllib.request.urlopen(req, timeout=25) as response:
                blob = response.read(24)
                content_type = response.headers.get("content-type", "")
        except urllib.error.HTTPError as error:
            if error.code == 429:
                time.sleep(3 + attempt * 3)
                continue
            return False
        except Exception:
            time.sleep(1 + attempt)
            continue
        if not content_type.startswith("image/"):
            return False
        return (
            blob.startswith(b"\xff\xd8")
            or blob.startswith(b"\x89PNG")
            or blob.startswith(b"GIF")
            or blob.startswith(b"RIFF")
        )
    return False


def main() -> None:
    dump = load_dump()
    pool = [movie for movie in dump if usable(movie)]
    print(f"usable movies: {len(pool)}", flush=True)

    buckets: dict[str, list[dict]] = defaultdict(list)
    for movie in pool:
        genres = normalize_genres(movie.get("genres") or [])
        # Rarest quota genre owns the movie during selection.
        owner = min(genres, key=lambda genre: (QUOTA[genre], genre))
        movie = dict(movie)
        movie["_genres"] = genres
        movie["_score"] = heuristic(movie)
        buckets[owner].append(movie)

    candidates: list[dict] = []
    for genre, quota in QUOTA.items():
        ranked = sorted(buckets.get(genre, []), key=lambda movie: movie["_score"], reverse=True)
        take = ranked[: quota * 4]
        print(f"  {genre}: bucket {len(ranked)} candidates {len(take)}", flush=True)
        candidates.extend(take)

    cache: dict[str, int] = {}
    if CACHE.exists():
        cache = {str(k): int(v) for k, v in json.loads(CACHE.read_text()).items()}
        # Earlier runs quoted already-encoded titles, so any key with % is untrustworthy.
        for key in [key for key in cache if "%" in key]:
            cache.pop(key)

    missing = [movie["href"] for movie in candidates if movie["href"] not in cache]
    print(f"pageview lookups: {len(missing)} (cache {len(cache)})", flush=True)
    done = 0
    with ThreadPoolExecutor(max_workers=8) as executor:
        futures = {executor.submit(pageviews, href, cache): href for href in missing}
        for future in as_completed(futures):
            future.result()
            done += 1
            if done % 100 == 0:
                CACHE.parent.mkdir(parents=True, exist_ok=True)
                with CACHE_LOCK:
                    snapshot = dict(cache)
                CACHE.write_text(json.dumps(snapshot))
                print(f"  pageviews {done}/{len(missing)}", flush=True)
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    with CACHE_LOCK:
        CACHE.write_text(json.dumps(dict(cache)))

    selected: list[dict] = []
    for genre, quota in QUOTA.items():
        ranked = sorted(
            (movie for movie in candidates if movie.get("_genres") and min(movie["_genres"], key=lambda item: (QUOTA[item], item)) == genre),
            key=lambda movie: (cache.get(movie["href"], 0), movie["_score"]),
            reverse=True,
        )
        # The owner was computed the same way, so filter by stored owner via genre buckets rebuilt:
        selected.extend(ranked[:quota])

    # Rebuild selection cleanly from buckets so ownership stays consistent.
    selected = []
    for genre, quota in QUOTA.items():
        ranked = [movie for movie in buckets[genre] if movie in candidates or True]
        # candidates is a subset; intersect by href
        wanted = {movie["href"] for movie in candidates if min(movie["_genres"], key=lambda item: (QUOTA[item], item)) == genre}
        ranked = [movie for movie in buckets[genre] if movie["href"] in wanted]
        ranked.sort(key=lambda movie: (cache.get(movie["href"], 0), movie["_score"]), reverse=True)
        selected.extend(ranked[:quota])

    print(f"selected before image check: {len(selected)}", flush=True)

    def pack(movie: dict) -> dict | None:
        poster = poster_url(str(movie["thumbnail"]))
        if not poster:
            return None
        genres = movie["_genres"]
        cast = [str(name) for name in (movie.get("cast") or [])[:6]]
        return {
            "id": slugify(str(movie["title"]), int(movie["year"])),
            "title": str(movie["title"]).strip(),
            "year": int(movie["year"]),
            "genres": genres,
            "cast": cast,
            "overview": trim_overview(str(movie["extract"])),
            "poster": poster,
            "wiki": "https://en.wikipedia.org/wiki/"
            + urllib.parse.quote(urllib.parse.unquote(str(movie["href"])), safe="()_:'!"),
            "views": int(cache.get(movie["href"], 0)),
            "_href": movie["href"],
        }

    packed = [record for movie in selected if (record := pack(movie))]
    # Unique ids.
    seen_ids: set[str] = set()
    unique: list[dict] = []
    for record in packed:
        base = record["id"]
        if base in seen_ids:
            continue
        seen_ids.add(base)
        unique.append(record)

    print(f"checking {len(unique)} posters...", flush=True)
    ok_flags: dict[str, bool] = {}
    checked = 0
    with ThreadPoolExecutor(max_workers=2) as executor:
        futures = {executor.submit(image_ok, record["poster"]): record["id"] for record in unique}
        for future in as_completed(futures):
            ok_flags[futures[future]] = future.result()
            checked += 1
            if checked % 50 == 0:
                print(f"  posters {checked}/{len(unique)}", flush=True)

    kept = [record for record in unique if ok_flags.get(record["id"])]
    dropped = len(unique) - len(kept)
    print(f"dropped broken posters: {dropped}", flush=True)

    # Backfill from the same genre using the next pageview-ranked titles.
    kept_hrefs = {record["_href"] for record in kept}
    backfill: list[dict] = []
    need: Counter[str] = Counter()
    have: Counter[str] = Counter()
    for record in kept:
        owner = min(record["genres"], key=lambda genre: (QUOTA[genre], genre))
        have[owner] += 1
    for genre, quota in QUOTA.items():
        if have[genre] < quota:
            need[genre] = quota - have[genre]
    if need:
        print(f"backfilling {dict(need)}", flush=True)
        extras: list[dict] = []
        for genre, missing_count in need.items():
            ranked = sorted(
                buckets[genre],
                key=lambda movie: (cache.get(movie["href"], 0), movie["_score"]),
                reverse=True,
            )
            taken = 0
            for movie in ranked:
                if movie["href"] in kept_hrefs:
                    continue
                record = pack(movie)
                if not record or record["id"] in seen_ids:
                    continue
                extras.append(record)
                taken += 1
                if taken >= missing_count + 4:
                    break
        extra_ok: dict[str, bool] = {}
        with ThreadPoolExecutor(max_workers=2) as executor:
            futures = {executor.submit(image_ok, record["poster"]): record["id"] for record in extras}
            for future in as_completed(futures):
                extra_ok[futures[future]] = future.result()
        filled: Counter[str] = Counter()
        for record in extras:
            owner = min(record["genres"], key=lambda genre: (QUOTA[genre], genre))
            if not extra_ok.get(record["id"]):
                continue
            if filled[owner] >= need[owner]:
                continue
            if record["id"] in seen_ids:
                continue
            seen_ids.add(record["id"])
            kept_hrefs.add(record["_href"])
            backfill.append(record)
            filled[owner] += 1
        kept.extend(backfill)

    for record in kept:
        record.pop("_href", None)
    kept.sort(key=lambda record: (-record["views"], record["title"]))

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(kept, indent=2, ensure_ascii=False) + "\n")
    genre_counts = Counter(genre for record in kept for genre in record["genres"])
    zero_views = sum(1 for record in kept if record["views"] <= 0)
    print(f"wrote {len(kept)} movies to {OUT}", flush=True)
    print(f"zero pageviews: {zero_views}", flush=True)
    print("genre tags:", genre_counts.most_common(), flush=True)
    if len(kept) < 400:
        raise SystemExit(f"catalog too small: {len(kept)}")


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(130)
