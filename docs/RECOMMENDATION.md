# Recommendation methods

Mini Netflix is a local lab for search and recommendation. It ranks a fixed catalog of films. It does not stream video, and it does not learn from anyone except the simulated audience described below and the watches you store in this browser.

## Data the scores can see

Each film has a title, year, genres, a short cast list, a Wikipedia lead paragraph, a poster URL, and a view count.

- Metadata and posters come from the MIT-licensed [Wikipedia movie dump](https://github.com/servant-42/wikipedia-movie-data). Posters are loaded from Wikimedia at 330 pixels wide. The image files are not stored in this repository.
- `views` is the sum of English Wikipedia human pageviews for that article during calendar year 2025 (`all-access`, agent `user`). That is encyclopedia attention, not box office and not a streaming chart.
- Sign in as one of five local demo accounts (password `demo`). Each account starts with a watch history in its genres. That profile lives in this browser under `mini-netflix-profile-v2:<account>`. Signing out does not delete it.

Films were chosen so the shelves are not only dramas: each title is filed under its rarest genre quota, then kept if it was among the most-viewed candidates in that quota and the poster URL returned an image.

## 1. Lexical search

Used on the Search page, in the header, and when you pick a seed in Experiments.

The query is lowercased. The score is a sum of signals, then divided by 100 so it sits near 0–1:

- Exact title match scores 100.
- A title prefix scores `42 + 48 * (query length / title length)`, so a long prefix beats a two-letter one.
- Token overlap with the title scores up to 62, plus 16 when every query word is in the title.
- Each matched genre adds 14. Each matched cast name adds 12, capped at three names.
- A query of at least 8 characters that occurs verbatim in the overview adds 24. Otherwise, distinctive overview words add a small bonus.
- If the score is still under 60, a Levenshtein distance of 1 or 2 against the full title, or a distance of 1 against a title word of length at least 5, rescues typos.

Stopwords such as "the" and "film" are dropped before token overlap. A few aliases expand first: `scifi` and `sci-fi` become `science fiction`, `animation` becomes `animated`.

Results below 18 are discarded.

## 2. TF–IDF content model

Used for the TF–IDF search column, for content recommendations, and as the content term inside the hybrid.

Each film is one document: the title repeated three times (so the name outweighs the plot), then the overview, genres, and cast. Tokens are letters and digits of length at least 2, minus the same stopword list. Term frequency is `1 + ln(count)`. Inverse document frequency is `ln((N + 1) / (df + 1)) + 1`. Each vector is L2-normalized. Similarity is cosine.

A query uses the same tokenizer plus the aliases above. Words that never appear in the catalog get no weight, because they cannot match.

Search on the Search page uses that cosine alone.

Recommendations labeled “content” mix the cosine with genre overlap, because Wikipedia lead sentences often share boilerplate and little plot:

```
content = 0.62 * cosine + 0.38 * genre Jaccard
```

Genre Jaccard is the overlap of genre sets. For a profile, the genre term is the best Jaccard against any film you touched, not against the union of every genre in your history. For a profile, the text vector is the weighted average of the films you touched, L2-normalized again:

- My list contributes 0.45
- Watched contributes 1
- Liked contributes 1.7

If a title is in more than one of those sets, the larger weight wins.

Reasons shown in the interface are the tokens with the largest product of query weight and document weight, plus shared genres.

This model follows wording. Two films that both say "heist" and "crew" look alike even when audiences would not group them. Wikipedia leads also repeat phrases such as "American film", which the stopword list only partly removes.

## 3. Item–item collaborative filtering

There is no real audience in this project, so the similarity matrix is built from a simulated cohort of 96 viewers. The random number generator is seeded (`20251205`), so the matrix does not change between page loads.

Each viewer draws two preferred genres. The draw is weighted by `1 / sqrt(count)` so a small genre is still someone's favorite. For each film, the chance they watch it is `0.004 + 0.8 * overlap`, where overlap is the fraction of their preferred genres that the film carries. A watch is stored as 1. Skipped films stay 0. The background rate is small on purpose, so a viewer mostly watches the genres they prefer.

Item similarity is the cosine of these implicit watch vectors, counted only across viewers who watched both films. Pairs with similarity at or below 0.12 are dropped. Each film keeps its top 80 neighbors. The vectors are not mean-centered. Centering would erase a viewer who liked every film they watched at the same strength, and the lab is demonstrating co-watching rather than rating prediction.

Given a seed, the collaborative score is that neighbor similarity, or 0 when the film is outside the top 80. Given a profile, the score of a candidate is the sum of `similarity(candidate, history title) * history weight` over your history, then divided by the maximum so the column sits in 0–1. Titles already in the history are removed from every profile list, including the cold-start list.

Your watches do not rewrite the matrix. They are only the query. That is the usual item–item pattern, and it is also a limit: a taste the simulated cohort never expressed cannot create a new neighbor link.

Because the cohort was generated from genres, collaborative neighbors mostly recover genre neighborhoods, with some extra agreement when the random watches line up. It is the same math as item–item collaborative filtering. It is not evidence about real viewers.

## 4. Popularity

Popularity is `log(1 + views)`, linearly scaled to 0–1 across this catalog. A film with no pageviews sits at 0. Ties break toward the title that is already more popular, then by title.

Cold start (empty watched, liked, and list) shows this ranking, with a genre diversity pass on the Browse page so the first shelf is not eight films from one genre.

## 5. Hybrid

Each candidate has three numbers in 0–1: content cosine (negative cosines are clipped to 0), collaborative score, and popularity. The hybrid score is the weighted average

```
(wc * content + wi * collaborative + wp * popularity) / (wc + wi + wp)
```

Default weights are content 0.50, collaborative 0.35, popularity 0.15. The Experiments page lets you move the weights. If every weight is 0, the ranker uses popularity alone.

Cold-start Top picks runs a light maximal marginal relevance pass so the row is not twelve near-duplicates. Diversity uses genre Jaccard similarity:

```
MMR = 0.72 * relevance − 0.28 * max genre overlap with films already chosen
```

Similarity shelves do not run that pass. "Because you watched" and "More like this" stay on the raw hybrid, and Top picks stays on the raw hybrid once you have any history. The experiment bench leaves MMR off unless you check it.

## What each shelf uses

- Trending now: popularity only.
- Top picks for you: hybrid on your profile. An empty profile uses popularity and then MMR. After you watch or like something, MMR is left off.
- Because you watched: raw hybrid against the latest watched or liked title.
- More like this: raw hybrid against the open title.
- Search: lexical and TF–IDF side by side. They are not blended.

## Metrics on the experiment bench

For a list of eight films:

- Diversity is the average pairwise `1 − genre Jaccard`. 1 means no pair shares a genre. 0 means every pair has the same genre set.
- Popularity is the average scaled pageview score.
- Novelty is `1 − popularity`. A list of obscure films scores higher. Obscure here means rarely read on Wikipedia in 2025, not "hard to find in a cinema."
- Agreement is the Jaccard overlap of title ids between a single method and the hybrid list.

The retrieval bake-off is separate. It asks both search methods to find 40 catalog films from three questions: the exact title, the title with the fourth character deleted, and eight words from the second sentence of the overview with the title words removed. Recall at 10 is the fraction of questions whose source film appears in the top 10.
