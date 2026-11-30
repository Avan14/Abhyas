// Hand-drawn SVG motifs. All decorative: the text beside them carries the meaning.
const PETAL = 'M0 -24C20 -44 18 -68 0 -86C-18 -68 -20 -44 0 -24Z'
const INNER = 'M0 -14C10 -26 10 -40 0 -52C-10 -40 -10 -26 0 -14Z'
const turns = (count, offset = 0) => Array.from({ length: count }, (_, i) => offset + (i * 360) / count)

export const Rangoli = ({ className = '' }) => (
  <svg className={`rangoli ${className}`} viewBox="-100 -100 200 200" aria-hidden="true">
    {turns(8).map((angle, i) => (
      <path key={angle} className="petal" d={PETAL} pathLength="1" transform={`rotate(${angle})`} style={{ '--i': i }} />
    ))}
    {turns(8, 22.5).map((angle, i) => (
      <path key={angle} className="petal inner" d={INNER} pathLength="1" transform={`rotate(${angle})`} style={{ '--i': i + 4 }} />
    ))}
    {turns(16, 11.25).map((angle) => <circle key={angle} className="dot" cy="-93" r="3.5" transform={`rotate(${angle})`} />)}
    <circle className="eye" r="11" />
  </svg>
)

export const Diya = ({ lit }) => (
  <svg className={`diya${lit ? ' lit' : ''}`} viewBox="0 0 40 40" aria-hidden="true">
    {lit ? (
      <g className="flame">
        <path d="M20 3C28 12 28 21 20 24C12 21 12 12 20 3Z" fill="var(--marigold)" />
        <path d="M20 11C24 16 24 21 20 23C16 21 16 16 20 11Z" fill="#ffd86b" />
      </g>
    ) : (
      <path d="M20 19v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    )}
    <path className="bowl" d="M4 24C8 34 14 37 20 37S32 34 36 24C30 27 25 28 20 28S10 27 4 24Z" />
  </svg>
)

export const MicIcon = () => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
    <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
)

export const SpeakerIcon = () => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 9.5h3.5L13 5v14l-5.5-4.5H4Z" fill="currentColor" />
    <path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
)
