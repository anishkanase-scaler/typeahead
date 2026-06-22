export default function Suggestions({ items, prefix, activeIndex, source, onPick }) {
  return (
    <ul className="suggestions">
      <li className="src">
        {items.length} suggestions ·{' '}
        <span className={`chip ${source}`}>
          {source === 'cache' ? 'cache hit' : 'from DB'}
        </span>
      </li>
      {items.map((s, i) => {
        const head = s.query.slice(0, prefix.length);
        const tail = s.query.slice(prefix.length);
        return (
          <li
            key={s.query}
            className={i === activeIndex ? 'active' : ''}
            onMouseDown={(e) => { e.preventDefault(); onPick(s.query); }}
          >
            <span className="text"><b>{head}</b>{tail}</span>
            <span className="count">{s.count.toLocaleString()}</span>
          </li>
        );
      })}
    </ul>
  );
}
