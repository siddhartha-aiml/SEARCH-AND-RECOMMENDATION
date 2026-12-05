# Mini Netflix

A local search and recommendation lab with a Netflix-style shelf, a few hundred films, and a bench that compares the rankers.

Posters are loaded from Wikimedia. The app does not stream video.

## Run it

```bash
npm install
npm test
npm run dev
```

Open the URL Vite prints (http://127.0.0.1:5173).

- **Browse** shows a featured title, top picks, genre shelves, and a "because you watched" row after you mark something.
- **Search** runs lexical search and TF–IDF on the same query.
- **Experiments** compares content, item–item, popularity, and a hybrid, then can save the metrics or run a retrieval bake-off.
- **My list** is the browser profile those rankers read.
- **Methods** is the write-up of every score.

## Methods

The short version:

| Method | What it uses |
| --- | --- |
| Lexical search | Title, prefix, tokens, cast, genre, overview phrase, Levenshtein distance ≤ 2 |
| TF–IDF content | Search uses cosine on title, overview, genres, and cast. Recommendations mix that cosine (62%) with genre overlap (38%) |
| Item–item | Cosine of implicit watches from a seeded simulated cohort of 96 viewers |
| Popularity | Log of English Wikipedia pageviews in 2025, scaled inside this catalog |
| Hybrid | Weighted average of the three, default 0.50 / 0.35 / 0.15, optional genre MMR |

Full definitions, including the profile weights and the metrics, are in [docs/RECOMMENDATION.md](docs/RECOMMENDATION.md). How to read a run is in [docs/EXPERIMENTS.md](docs/EXPERIMENTS.md). The same pages are inside the app under Methods.

## Catalog

`src/data/movies.json` is built by `scripts/build_catalog.py` from the MIT-licensed Wikipedia movie dump by [servant-42](https://github.com/servant-42/wikipedia-movie-data). The script keeps several hundred films spread across genres, rewrites poster URLs to a 330px Wikimedia thumbnail, drops posters that do not download, and stores 2025 Wikipedia pageviews. Rebuild with:

```bash
npm run catalog
```

The pageview cache (`scripts/.pageview-cache.json`) is local and is not part of the app.

## Tests

`npm test` checks typo distance, TF–IDF cosine, lexical and plot search, the simulated neighborhood, popularity order, profile content, and the diversity metrics. It also checks that the committed catalog has several hundred films with posters.
