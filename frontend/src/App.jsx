import { useState, useEffect, useCallback, useRef } from 'react';
import SearchBar from './components/SearchBar.jsx';
import Suggestions from './components/Suggestions.jsx';
import Trending from './components/Trending.jsx';
import ModeToggle from './components/ModeToggle.jsx';
import { getSuggestions, submitSearch, getTrending, getConfig } from './api.js';

export default function App() {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('basic');          // basic | trending
  const [suggestions, setSuggestions] = useState([]);
  const [source, setSource] = useState(null);          // "cache" | "db"
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);  // keyboard highlight
  const [trending, setTrending] = useState([]);
  const [response, setResponse] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [cfg, setCfg] = useState({ min_prefix_chars: 1, max_suggestions: 10 });
  const searchWrapRef = useRef(null);

  const refreshTrending = useCallback(() => {
    getTrending().then((d) => setTrending(d.items || [])).catch(() => {});
  }, []);

  useEffect(() => {
    getConfig().then(setCfg).catch(() => {});
    refreshTrending();
  }, [refreshTrending]);

  // Close the suggestions dropdown when clicking anywhere outside the search box.
  useEffect(() => {
    function onDocMouseDown(e) {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, []);

  // Debounced suggestions: wait until the user pauses typing (180ms) before calling.
  useEffect(() => {
    const q = query.trim();
    if (q.length < (cfg.min_prefix_chars || 1)) {
      setSuggestions([]); setOpen(false); setSource(null);
      return undefined;
    }
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const data = await getSuggestions(q, mode);
        setSuggestions(data.suggestions || []);
        setSource(data.source);
        setOpen((data.suggestions || []).length > 0);
        setActiveIndex(-1);
        setError(null);
      } catch (e) {
        setError('Could not load suggestions: ' + e.message);
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [query, mode, cfg.min_prefix_chars]);

  async function doSearch(text) {
    const q = (text ?? query).trim();
    if (!q) return;
    setOpen(false);
    try {
      const data = await submitSearch(q);
      setResponse({ query: q, message: data.message });
      setError(null);
      // Counts are written in BATCHES (~every 2s), not per click — so the DB/trending
      // updates shortly after, not instantly. Refresh now (in case a flush already
      // happened) and again just after the next flush so a single click still shows up.
      refreshTrending();
      setTimeout(refreshTrending, 2300);
    } catch (e) {
      setError('Search failed: ' + e.message);
    }
  }

  function onKeyDown(e) {
    if (!open) {
      if (e.key === 'Enter') doSearch();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, suggestions.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      if (activeIndex >= 0 && suggestions[activeIndex]) {
        const picked = suggestions[activeIndex].query;
        setQuery(picked);
        doSearch(picked);
      } else {
        doSearch();
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  function pick(q) {
    setQuery(q);
    doSearch(q);
  }

  // Clicking back into the input re-opens the dropdown if we still have results.
  function reopenIfHasResults() {
    setActiveIndex(-1); // so Enter searches the typed text, not a stale highlight
    if (query.trim().length >= (cfg.min_prefix_chars || 1) && suggestions.length > 0) {
      setOpen(true);
    }
  }

  return (
    <div className="app">
      <header className="head">
        <h1>Search Typeahead</h1>
        <p className="sub">
          Postgres + Redis (consistent hashing) + batch writes ·
          {' '}ranking: <b>{mode}</b>
        </p>
      </header>

      <div className="search-wrap" ref={searchWrapRef}>
        <SearchBar
          query={query}
          onChange={setQuery}
          onKeyDown={onKeyDown}
          onSearch={() => doSearch()}
          onFocus={reopenIfHasResults}
          loading={loading}
        />
        {open && (
          <Suggestions
            items={suggestions}
            prefix={query.trim().toLowerCase()}
            activeIndex={activeIndex}
            source={source}
            onPick={pick}
          />
        )}
      </div>

      <ModeToggle mode={mode} onChange={setMode} />

      {response && (
        <div className="response">
          <b>{response.query}</b> &rarr; {response.message}
        </div>
      )}
      {error && <div className="error">{error}</div>}

      <Trending items={trending} onPick={pick} />

      <footer className="foot">
        Keyboard: <kbd>Enter</kbd> search · <kbd>↑</kbd><kbd>↓</kbd> navigate suggestions · <kbd>Esc</kbd> close
      </footer>
    </div>
  );
}
