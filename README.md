# Movie

A dark, cinematic movie & TV browser. Static HTML/CSS/JS, no build step, ready for GitHub Pages.

- Trending, popular, top-rated, now-playing and upcoming rows
- Browse movies/TV by genre and sort
- Live search
- Detail pages with cast, seasons, recommendations
- Trailers in a built-in player (YouTube)
- **Where to Watch**: the streaming, free, rent and buy services for each title, by region (data from TMDB / JustWatch)
- Watchlist saved in your browser

## Setup

1. Get a free API key at https://www.themoviedb.org/settings/api
2. Either paste it into `config.js`, or leave it empty and the site will ask for it on first load (stored in `localStorage`).

## Run locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000

## Deploy on GitHub Pages

Settings → Pages → Source: *Deploy from a branch* → pick the branch and `/ (root)`.

---
Data from [TMDB](https://www.themoviedb.org/). This product uses the TMDB API but is not endorsed or certified by TMDB.
