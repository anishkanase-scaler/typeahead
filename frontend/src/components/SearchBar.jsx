export default function SearchBar({ query, onChange, onKeyDown, onSearch, onFocus, loading }) {
  return (
    <div className="searchbar">
      <input
        autoFocus
        type="text"
        value={query}
        placeholder="Search… (try 'jav', 'iph', 'bank of')"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
        onClick={onFocus}
        autoComplete="off"
        spellCheck="false"
      />
      <button onClick={onSearch}>Search</button>
      {loading && <span className="spinner" aria-label="loading" />}
    </div>
  );
}
