export default function ModeToggle({ mode, onChange }) {
  return (
    <div className="modetoggle">
      <span className="label">Ranking</span>
      <button className={mode === 'basic' ? 'active' : ''} onClick={() => onChange('basic')}>
        Basic (popularity)
      </button>
      <button className={mode === 'trending' ? 'active' : ''} onClick={() => onChange('trending')}>
        Trending (recency-aware)
      </button>
      <span className="note">same <code>/suggest</code> endpoint · sends the <code>X-Ranking-Mode</code> header</span>
    </div>
  );
}
