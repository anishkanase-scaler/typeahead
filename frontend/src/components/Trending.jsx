export default function Trending({ items, onPick }) {
  return (
    <section className="trending">
      <h2>Trending now</h2>
      {items.length === 0 ? (
        <p className="muted">No recent searches yet — submit a few searches to see this update.</p>
      ) : (
        <ol>
          {items.map((it, i) => (
            <li key={it.query} onClick={() => onPick(it.query)}>
              <span className="rank">{i + 1}</span>
              <span className="q">{it.query}</span>
              <span className="metric">recent {it.recent}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
