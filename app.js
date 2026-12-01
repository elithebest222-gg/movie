(() => {
  "use strict";

  const API = "https://api.themoviedb.org/3";
  const IMG = "https://image.tmdb.org/t/p/";
  const app = document.getElementById("app");
  const nav = document.getElementById("nav");
  const modal = document.getElementById("trailerModal");
  const player = document.getElementById("player");
  const searchForm = document.getElementById("searchForm");
  const searchInput = document.getElementById("searchInput");

  /* ---------------- Storage helpers ---------------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
    del(k) { try { localStorage.removeItem(k); } catch {} },
  };

  const getKey = () => (window.TMDB_KEY || store.get("tmdb_key", "") || "").trim();
  const region = () => store.get("region", (navigator.language.split("-")[1] || "US").toUpperCase());

  /* ---------------- API ---------------- */
  const cache = new Map();
  async function tmdb(path, params = {}) {
    const key = getKey();
    const url = new URL(API + path);
    const headers = { accept: "application/json" };
    // v4 read tokens are long JWTs; v3 keys are 32 hex chars.
    if (key.length > 40) headers.Authorization = `Bearer ${key}`;
    else url.searchParams.set("api_key", key);
    Object.entries(params).forEach(([k, v]) => v != null && url.searchParams.set(k, v));
    const id = url.toString();
    if (cache.has(id)) return cache.get(id);
    const p = fetch(id, { headers }).then(async (r) => {
      if (r.status === 401) { store.del("tmdb_key"); throw new Error("auth"); }
      if (!r.ok) throw new Error(`TMDB ${r.status}`);
      return r.json();
    });
    cache.set(id, p);
    p.catch(() => cache.delete(id));
    return p;
  }

  /* ---------------- Utils ---------------- */
  const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const year = (d) => (d ? d.slice(0, 4) : "");
  const title = (m) => m.title || m.name || "Untitled";
  const date = (m) => m.release_date || m.first_air_date || "";
  const typeOf = (m, fallback) => m.media_type || fallback || (m.first_air_date !== undefined ? "tv" : "movie");
  const runtime = (n) => (n ? `${Math.floor(n / 60)}h ${n % 60}m` : "");
  const img = (path, size) => (path ? `${IMG}${size}${path}` : "");

  /* ---------------- Watchlist ---------------- */
  const watchlist = {
    all: () => store.get("watchlist", []),
    has: (type, id) => watchlist.all().some((x) => x.type === type && x.id === id),
    toggle(item) {
      let list = watchlist.all();
      const exists = list.some((x) => x.type === item.type && x.id === item.id);
      list = exists ? list.filter((x) => !(x.type === item.type && x.id === item.id)) : [item, ...list];
      store.set("watchlist", list);
      return !exists;
    },
  };

  /* ---------------- Components ---------------- */
  function card(m, fallbackType) {
    const type = typeOf(m, fallbackType);
    if (type === "person") return "";
    const rating = m.vote_average ? m.vote_average.toFixed(1) : "";
    const poster = img(m.poster_path, "w342");
    return `
      <a class="card" href="#/${type}/${m.id}" title="${esc(title(m))}">
        ${rating ? `<span class="badge">★ ${rating}</span>` : ""}
        ${poster ? `<img loading="lazy" src="${poster}" alt="${esc(title(m))}">` : `<div class="noimg">${esc(title(m))}</div>`}
        <div class="info"><b>${esc(title(m))}</b><small>${year(date(m))} · ${type === "tv" ? "TV" : "Movie"}</small></div>
      </a>`;
  }

  function row(heading, items, type) {
    if (!items || !items.length) return "";
    return `
      <section class="row">
        <h2>${esc(heading)}</h2>
        <div class="track-wrap">
          <button class="arrow left" aria-label="Scroll left">‹</button>
          <div class="track">${items.map((m) => card(m, type)).join("")}</div>
          <button class="arrow right" aria-label="Scroll right">›</button>
        </div>
      </section>`;
  }

  function hero(m, type, { detail = false } = {}) {
    const t = typeOf(m, type);
    const inList = watchlist.has(t, m.id);
    const rating = m.vote_average ? `<span class="rating">★ ${m.vote_average.toFixed(1)}</span>` : "";
    return `
      <section class="hero ${detail ? "detail-hero" : ""}">
        <div class="hero-bg" style="background-image:url('${img(m.backdrop_path, "original")}')"></div>
        ${detail ? "" : `
        <div class="hero-content">
          <h1>${esc(title(m))}</h1>
          <div class="meta">${rating}<span>${year(date(m))}</span><span class="pill">${t === "tv" ? "TV Series" : "Movie"}</span></div>
          <p class="overview">${esc(m.overview)}</p>
          <div class="actions">
            <button class="btn btn-primary" data-trailer="${t}/${m.id}">▶ Play Trailer</button>
            <a class="btn btn-ghost" href="#/${t}/${m.id}">ⓘ More Info</a>
            <button class="btn btn-ghost ${inList ? "on" : ""}" data-watch='${esc(JSON.stringify(mini(m, t)))}'>${inList ? "✓ In Watchlist" : "+ Watchlist"}</button>
          </div>
        </div>`}
      </section>`;
  }

  const mini = (m, type) => ({ id: m.id, type, title: title(m), poster_path: m.poster_path, vote_average: m.vote_average, date: date(m) });

  /* ---------------- Views ---------------- */
  async function viewHome() {
    app.innerHTML = `<div class="loader skeleton"></div>`;
    const [trending, popMovies, topMovies, nowPlaying, popTv, topTv, upcoming] = await Promise.all([
      tmdb("/trending/all/week"),
      tmdb("/movie/popular"),
      tmdb("/movie/top_rated"),
      tmdb("/movie/now_playing"),
      tmdb("/tv/popular"),
      tmdb("/tv/top_rated"),
      tmdb("/movie/upcoming"),
    ]);
    const featured = trending.results.filter((m) => m.backdrop_path && m.media_type !== "person");
    const pick = featured[Math.floor(Math.random() * Math.min(8, featured.length))];
    const saved = watchlist.all();
    app.innerHTML = `
      ${pick ? hero(pick) : ""}
      <div class="rows">
        ${row("Trending This Week", trending.results)}
        ${saved.length ? row("Your Watchlist", saved.map(fromMini)) : ""}
        ${row("Popular Movies", popMovies.results, "movie")}
        ${row("Now in Theaters", nowPlaying.results, "movie")}
        ${row("Popular TV Shows", popTv.results, "tv")}
        ${row("Top Rated Movies", topMovies.results, "movie")}
        ${row("Top Rated TV", topTv.results, "tv")}
        ${row("Coming Soon", upcoming.results, "movie")}
      </div>`;
  }

  const fromMini = (x) => ({ id: x.id, media_type: x.type, title: x.title, poster_path: x.poster_path, vote_average: x.vote_average, release_date: x.date });

  async function viewBrowse(type, params) {
    const genres = (await tmdb(`/genre/${type}/list`)).genres;
    const genre = params.get("genre") || "";
    const sort = params.get("sort") || "popularity.desc";
    let page = 1;
    const sorts = [["popularity.desc", "Popular"], ["vote_average.desc", "Top Rated"], ["primary_release_date.desc", "Newest"]];
    app.innerHTML = `
      <div class="page">
        <h1>${type === "tv" ? "TV Shows" : "Movies"}</h1>
        <div class="chips">${sorts.map(([v, l]) => `<a class="chip ${sort === v ? "active" : ""}" href="#/browse/${type}?sort=${v}${genre ? `&genre=${genre}` : ""}">${l}</a>`).join("")}</div>
        <div class="chips">
          <a class="chip ${!genre ? "active" : ""}" href="#/browse/${type}?sort=${sort}">All</a>
          ${genres.map((g) => `<a class="chip ${String(g.id) === genre ? "active" : ""}" href="#/browse/${type}?sort=${sort}&genre=${g.id}">${esc(g.name)}</a>`).join("")}
        </div>
        <div class="grid" id="grid"></div>
        <button class="btn btn-ghost more" id="more">Load more</button>
      </div>`;
    const grid = document.getElementById("grid");
    const more = document.getElementById("more");
    const sortKey = type === "tv" ? sort.replace("primary_release_date", "first_air_date") : sort;
    async function load() {
      more.disabled = true;
      const data = await tmdb(`/discover/${type}`, {
        page, sort_by: sortKey, with_genres: genre || null,
        "vote_count.gte": sort.startsWith("vote_average") ? 300 : null,
        "primary_release_date.lte": type === "movie" ? new Date().toISOString().slice(0, 10) : null,
        "first_air_date.lte": type === "tv" ? new Date().toISOString().slice(0, 10) : null,
      });
      grid.insertAdjacentHTML("beforeend", data.results.map((m) => card(m, type)).join(""));
      more.hidden = page >= data.total_pages;
      more.disabled = false;
      page++;
    }
    more.onclick = load;
    await load();
  }

  async function viewSearch(q) {
    searchInput.value = q;
    app.innerHTML = `<div class="page"><h1>Results for “${esc(q)}”</h1><div class="grid" id="grid"></div></div>`;
    if (!q) return;
    const data = await tmdb("/search/multi", { query: q, include_adult: false });
    const items = data.results.filter((m) => m.media_type !== "person");
    document.getElementById("grid").innerHTML = items.length ? items.map((m) => card(m)).join("") : `<p class="empty">Nothing found.</p>`;
  }

  function viewWatchlist() {
    const list = watchlist.all();
    app.innerHTML = `
      <div class="page">
        <h1>Your Watchlist</h1>
        ${list.length ? `<div class="grid">${list.map((x) => card(fromMini(x))).join("")}</div>`
          : `<p class="empty">Nothing saved yet. Hit “+ Watchlist” on any title.</p>`}
      </div>`;
  }

  function providersBlock(data) {
    const r = data?.results?.[region()];
    if (!r) return `<p class="empty">No streaming info for ${esc(region())}.</p>`;
    const groups = [["flatrate", "Stream"], ["free", "Free"], ["ads", "Free with ads"], ["rent", "Rent"], ["buy", "Buy"]];
    const html = groups
      .filter(([k]) => r[k]?.length)
      .map(([k, label]) => `
        <div class="prov-group"><small>${label}</small>
          <div class="prov-list">${r[k].map((p) => `
            <a class="prov" href="${esc(r.link)}" target="_blank" rel="noopener" title="${esc(p.provider_name)}">
              <img src="${img(p.logo_path, "w92")}" alt="${esc(p.provider_name)}">
            </a>`).join("")}</div>
        </div>`).join("");
    return html || `<p class="empty">Not currently available to stream in ${esc(region())}.</p>`;
  }

  async function viewDetail(type, id) {
    app.innerHTML = `<div class="loader skeleton"></div>`;
    const m = await tmdb(`/${type}/${id}`, { append_to_response: "credits,recommendations,similar,videos,watch/providers" });
    const inList = watchlist.has(type, m.id);
    const run = type === "movie" ? runtime(m.runtime) : m.number_of_seasons ? `${m.number_of_seasons} Season${m.number_of_seasons > 1 ? "s" : ""}` : "";
    const cast = (m.credits?.cast || []).slice(0, 18);
    const recs = m.recommendations?.results?.length ? m.recommendations.results : m.similar?.results;
    const director = type === "movie" ? m.credits?.crew?.find((c) => c.job === "Director")?.name : m.created_by?.map((c) => c.name).join(", ");
    document.title = `${title(m)} · Movie`;
    app.innerHTML = `
      ${hero(m, type, { detail: true })}
      <div class="detail">
        ${m.poster_path ? `<img class="poster" src="${img(m.poster_path, "w500")}" alt="${esc(title(m))}">` : "<div></div>"}
        <div>
          <h1>${esc(title(m))}</h1>
          ${m.tagline ? `<p class="tagline">${esc(m.tagline)}</p>` : ""}
          <div class="meta">
            ${m.vote_average ? `<span class="rating">★ ${m.vote_average.toFixed(1)}</span>` : ""}
            <span>${year(date(m))}</span>${run ? `<span>${run}</span>` : ""}
            <span class="pill">${type === "tv" ? "TV Series" : "Movie"}</span>
            ${director ? `<span>${type === "tv" ? "Created by" : "Directed by"} ${esc(director)}</span>` : ""}
          </div>
          <div class="genres">${(m.genres || []).map((g) => `<a class="chip" href="#/browse/${type}?genre=${g.id}">${esc(g.name)}</a>`).join("")}</div>
          <p class="overview">${esc(m.overview)}</p>
          <div class="actions">
            <button class="btn btn-primary" data-trailer="${type}/${m.id}">▶ Play Trailer</button>
            <button class="btn btn-ghost ${inList ? "on" : ""}" data-watch='${esc(JSON.stringify(mini(m, type)))}'>${inList ? "✓ In Watchlist" : "+ Watchlist"}</button>
          </div>
          <div class="providers">
            <h3>Where to Watch <select id="region" aria-label="Region">${regionOptions()}</select></h3>
            <div id="provBody">${providersBlock(m["watch/providers"])}</div>
          </div>
        </div>
      </div>
      ${cast.length ? `
      <section class="section"><h2>Cast</h2>
        <div class="cast">${cast.map((c) => `
          <div class="person">
            ${c.profile_path ? `<img loading="lazy" src="${img(c.profile_path, "w185")}" alt="${esc(c.name)}">` : `<div class="noimg"></div>`}
            <b>${esc(c.name)}</b><small>${esc(c.character || "")}</small>
          </div>`).join("")}</div>
      </section>` : ""}
      ${type === "tv" && m.seasons?.length ? `
      <section class="section"><h2>Seasons</h2>
        <div class="seasons">${m.seasons.filter((s) => s.season_number > 0).map((s) => `
          <div class="season">
            ${s.poster_path ? `<img loading="lazy" src="${img(s.poster_path, "w185")}" alt="">` : ""}
            <div><b>${esc(s.name)}</b><small>${s.episode_count} episodes · ${year(s.air_date)}</small></div>
          </div>`).join("")}</div>
      </section>` : ""}
      <div class="section">${row("More Like This", recs, type)}</div>`;

    document.getElementById("region").onchange = (e) => {
      store.set("region", e.target.value);
      document.getElementById("provBody").innerHTML = providersBlock(m["watch/providers"]);
    };
  }

  const REGIONS = ["US", "GB", "CA", "AU", "IE", "NZ", "IN", "DE", "FR", "ES", "IT", "NL", "SE", "NO", "DK", "FI", "BR", "MX", "AR", "JP", "KR", "PH", "ZA"];
  function regionOptions() {
    const cur = region();
    const list = REGIONS.includes(cur) ? REGIONS : [cur, ...REGIONS];
    return list.map((r) => `<option ${r === cur ? "selected" : ""}>${r}</option>`).join("");
  }

  function viewSetup(error) {
    app.innerHTML = `
      <div class="setup">
        <h1>Connect to TMDB</h1>
        <p>This site pulls movie and TV data from The Movie Database. Grab a free API key at
          <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener">themoviedb.org/settings/api</a>
          and paste it below. It's saved only in your browser.</p>
        ${error ? `<p style="color:#f87171">That key didn't work. Try again.</p>` : ""}
        <form id="keyForm">
          <input id="keyInput" placeholder="API key (v3) or Read Access Token (v4)" autocomplete="off" required>
          <button class="btn btn-primary" type="submit">Save & continue</button>
        </form>
      </div>`;
    document.getElementById("keyForm").onsubmit = (e) => {
      e.preventDefault();
      store.set("tmdb_key", document.getElementById("keyInput").value.trim());
      route();
    };
  }

  /* ---------------- Trailer modal ---------------- */
  async function openTrailer(path) {
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    player.innerHTML = `<div class="skeleton" style="height:100%"></div>`;
    const data = await tmdb(`/${path}/videos`);
    const vids = data.results.filter((v) => v.site === "YouTube");
    const v = vids.find((x) => x.type === "Trailer" && x.official) || vids.find((x) => x.type === "Trailer") || vids[0];
    player.innerHTML = v
      ? `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.key)}?autoplay=1&rel=0" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe>`
      : `<p class="empty">No trailer available.</p>`;
  }
  function closeTrailer() {
    modal.hidden = true;
    player.innerHTML = "";
    document.body.style.overflow = "";
  }

  /* ---------------- Events ---------------- */
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-trailer]");
    if (t) return openTrailer(t.dataset.trailer);
    if (e.target.closest("[data-close]")) return closeTrailer();
    const w = e.target.closest("[data-watch]");
    if (w) {
      const added = watchlist.toggle(JSON.parse(w.dataset.watch));
      w.classList.toggle("on", added);
      w.textContent = added ? "✓ In Watchlist" : "+ Watchlist";
      return;
    }
    const arrow = e.target.closest(".arrow");
    if (arrow) {
      const track = arrow.parentElement.querySelector(".track");
      track.scrollBy({ left: (arrow.classList.contains("left") ? -1 : 1) * track.clientWidth * 0.85, behavior: "smooth" });
    }
  });
  document.addEventListener("keydown", (e) => e.key === "Escape" && !modal.hidden && closeTrailer());
  window.addEventListener("scroll", () => nav.classList.toggle("solid", window.scrollY > 40), { passive: true });

  let debounce;
  searchInput.addEventListener("input", () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      const q = searchInput.value.trim();
      if (q.length > 1) location.hash = `#/search?q=${encodeURIComponent(q)}`;
    }, 350);
  });
  searchForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = searchInput.value.trim();
    if (q) location.hash = `#/search?q=${encodeURIComponent(q)}`;
  });

  /* ---------------- Router ---------------- */
  async function route() {
    const [path, qs] = (location.hash.slice(1) || "/").split("?");
    const params = new URLSearchParams(qs || "");
    const parts = path.split("/").filter(Boolean);
    document.title = "Movie";
    document.querySelectorAll(".links a").forEach((a) => {
      const r = a.dataset.route;
      a.classList.toggle("active", (r === "home" && !parts.length) || parts.includes(r));
    });
    if (!getKey()) return viewSetup();
    if (parts[0] !== "search") window.scrollTo(0, 0);
    try {
      if (!parts.length) await viewHome();
      else if (parts[0] === "browse") await viewBrowse(parts[1] === "tv" ? "tv" : "movie", params);
      else if (parts[0] === "search") await viewSearch(params.get("q") || "");
      else if (parts[0] === "watchlist") viewWatchlist();
      else if ((parts[0] === "movie" || parts[0] === "tv") && parts[1]) await viewDetail(parts[0], parts[1]);
      else await viewHome();
    } catch (err) {
      if (err.message === "auth") return viewSetup(true);
      console.error(err);
      app.innerHTML = `<div class="page"><h1>Something went wrong</h1><p class="empty">${esc(err.message)}</p></div>`;
    }
  }

  window.addEventListener("hashchange", route);
  route();
})();
