# How to read an experiment

The Experiments page is a bench for the four rankers in [RECOMMENDATION.md](RECOMMENDATION.md). Nothing is sent to a server. Sign in as one of the five demo accounts first. Saved runs stay in this browser under `mini-netflix-experiments-v1:<account>`.

## Set up a run

1. Choose a source. **One seed title** ranks other films against that film. **My history** ranks against watches (weight 1), likes (weight 1.7), and My List (weight 0.45). Mark titles from Browse or a film dialog first if you want a profile.
2. Move the three weights. They apply to the Hybrid column only. The other three columns are the pure methods, so you can see what the blend is mixing.
3. Leave **Diversify with genre MMR** off when you want the raw top eight. That is also what "Because you watched" and "More like this" use. Turn it on to match cold-start Top picks, which penalizes repeating the same genre set.
4. **Hide titles already in my history** removes watched, liked, and listed films from every column.

The lists update as you move a slider. **Save this run** writes one row to the log. **Download JSON** exports the log. Reset weights returns to 0.50 / 0.35 / 0.15.

## How to read the four columns

Each row shows the blended or pure score and the three parts `c` content, `i` item–item, `p` popularity. On a pure column, two of those parts may still be non-zero: they are computed and then multiplied by a zero weight. The first reason line says why the film is near the source (shared genres, shared words, or a simulated co-watch).

A healthy content column clusters plots and genres. It will also promote films that merely share Wikipedia phrasing.

A healthy item–item column clusters the simulated cohort's genres. If it looks almost the same as content, that is expected: the cohort was built from genres, and content also sees genre words. They diverge when the plot text points somewhere the fake viewers did not, or when a neighbor link is strong for a film whose overview is different.

The popularity column ignores the seed except to exclude it. If your hybrid list matches it, the popularity weight is doing the work.

An empty history makes every profile column fall back to popularity. The page says so.

## How to read the metrics

Compare diversity and novelty across columns on the same source before changing the catalog.

- Content diversity drops when the seed's genre is common and the plots share a template.
- Item–item diversity drops for the same reason when the cohort only co-rates that genre.
- Popularity diversity is whatever the most-read Wikipedia articles happen to be. In this catalog those articles were also sampled by genre, so the popular list is less narrow than a raw "most viewed films" chart would be.
- Novelty rises when you cut the popularity weight. That does not mean the films are better recommendations. It means they were read less often on Wikipedia in 2025.
- Agreement with hybrid tells you which ingredient the current weights are copying. If content agreement is near 1 and the others are near 0, the blend has collapsed to content.

Do not treat a single seed as a quality score. Run several seeds, and one profile after you have marked a handful of films, and look for a pattern.

## Retrieval bake-off

**Run bake-off** builds 40 questions from the catalog. The three questions:

- **Exact.** The film's title. Both methods should find it. Lexical is a bit cleaner on short titles.
- **Typo.** The title with the fourth character removed. Lexical should win, because of the edit-distance rule. TF–IDF has no typo model.
- **Plot.** Eight words from the second sentence, with the title words removed. TF–IDF should win, because those words are in the overview and often not in the title.

Recall at 10 is the share of the 40 films that came back in the top 10. A low plot score for TF–IDF usually means the second sentence is generic ("The film was released...") rather than a failure of cosine itself. A low typo score for lexical means the deleted character produced a distance greater than 2, which the ranker refuses to treat as a title match.

The bake-off is a retrieval check. It does not measure whether a recommendation is a good thing to watch.

## What this lab will not show you

- No offline precision against a held-out human rating set. There are no human ratings.
- No online click-through. Marking "watched" is the only feedback, and it changes the next profile query only.
- No matrix factorization, no sequence model, and no neural ranker. The point of the bench is to see lexical search, TF–IDF, item–item cosine, and a weighted hybrid on data you can open.
