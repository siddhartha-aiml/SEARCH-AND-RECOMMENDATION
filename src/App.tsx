import { useEffect, useMemo, useState } from "react";
import movies from "./data/movies.json";
import { MovieModal } from "./components/Modal";
import { createEngine } from "./engine/engine";
import { Browse } from "./pages/Browse";
import { Docs } from "./pages/Docs";
import { Experiments } from "./pages/Experiments";
import { Library } from "./pages/Library";
import { SearchPage } from "./pages/SearchPage";
import { readSession, writeSession, type Account } from "./accounts";
import { Login } from "./pages/Login";
import { useProfile } from "./profile";
import type { Movie } from "./types";

type Route = { path: string; query: string };

function readRoute(): Route {
  const url = new URL(window.location.href);
  return { path: url.pathname, query: url.searchParams.get("q") ?? "" };
}

export function App() {
  const engine = useMemo(() => createEngine(movies as Movie[]), []);
  const [account, setAccount] = useState<Account | null>(() => readSession());
  const { profile, toggle, clear, restore } = useProfile(account?.id ?? "ava");
  const [route, setRoute] = useState<Route>(readRoute);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [headerQuery, setHeaderQuery] = useState(route.query);

  const go = (path: string, query = "") => {
    const next = query ? `${path}?q=${encodeURIComponent(query)}` : path;
    window.history.pushState({}, "", next);
    setRoute({ path, query });
    window.scrollTo({ top: 0 });
  };

  useEffect(() => {
    const onPop = () => {
      const next = readRoute();
      setRoute(next);
      setHeaderQuery(next.query);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const open = (id: string) => setActiveId(id);
  const signIn = (next: Account) => {
    writeSession(next);
    setAccount(next);
  };
  const signOut = () => {
    writeSession(null);
    setAccount(null);
    setActiveId(null);
  };

  if (!account) {
    return (
      <div className="app">
        <Login onSignIn={signIn} />
      </div>
    );
  }

  return (
    <div className="app">
      <header className="top">
        <button type="button" className="logo" onClick={() => go("/")}>
          <span>N</span> Mini Netflix
        </button>
        <nav>
          <NavButton path="/" current={route.path} onClick={() => go("/")}>
            Browse
          </NavButton>
          <NavButton path="/search" current={route.path} onClick={() => go("/search", headerQuery)}>
            Search
          </NavButton>
          <NavButton path="/experiments" current={route.path} onClick={() => go("/experiments")}>
            Experiments
          </NavButton>
          <NavButton path="/library" current={route.path} onClick={() => go("/library")}>
            My list
          </NavButton>
          <NavButton path="/docs" current={route.path} onClick={() => go("/docs")}>
            Methods
          </NavButton>
        </nav>
        <form
          className="top-search"
          onSubmit={(event) => {
            event.preventDefault();
            go("/search", headerQuery.trim());
          }}
        >
          <label className="sr" htmlFor="top-search">
            Search
          </label>
          <input
            id="top-search"
            value={headerQuery}
            placeholder="Search"
            onChange={(event) => setHeaderQuery(event.target.value)}
          />
        </form>
        <div className="who">
          <span>{account.name}</span>
          <button type="button" className="nav" onClick={signOut}>
            Sign out
          </button>
        </div>
      </header>

      {route.path === "/search" ? (
        <SearchPage
          engine={engine}
          initialQuery={route.query}
          onQuery={(query) => {
            const next = query ? `/search?q=${encodeURIComponent(query)}` : "/search";
            window.history.replaceState({}, "", next);
            setRoute({ path: "/search", query });
            setHeaderQuery(query);
          }}
          onOpen={open}
        />
      ) : null}
      {route.path === "/experiments" ? (
        <Experiments key={account.id} engine={engine} profile={profile} userId={account.id} onOpen={open} />
      ) : null}
      {route.path === "/library" ? (
        <Library
          engine={engine}
          profile={profile}
          accountName={account.name}
          onOpen={open}
          onClear={clear}
          onRestore={restore}
        />
      ) : null}
      {route.path === "/docs" ? <Docs /> : null}
      {route.path !== "/search" && route.path !== "/experiments" && route.path !== "/library" && route.path !== "/docs" ? (
        <Browse engine={engine} profile={profile} onOpen={open} onToggle={toggle} />
      ) : null}

      {activeId ? (
        <MovieModal
          engine={engine}
          movieId={activeId}
          profile={profile}
          onToggle={toggle}
          onOpen={open}
          onClose={() => setActiveId(null)}
        />
      ) : null}

      <footer className="foot">
        <p>
          {engine.movies.length} films. Posters and plot text come from the English Wikipedia movie dump. Attention
          scores are Wikipedia pageviews for 2025. This lab does not stream video.
        </p>
      </footer>
    </div>
  );
}

function NavButton({
  path,
  current,
  onClick,
  children,
}: {
  path: string;
  current: string;
  onClick: () => void;
  children: string;
}) {
  const on = current === path || (path === "/" && current !== "/search" && current !== "/experiments" && current !== "/library" && current !== "/docs");
  return (
    <button type="button" className={on ? "nav on" : "nav"} onClick={onClick}>
      {children}
    </button>
  );
}
