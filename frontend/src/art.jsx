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

// The hero scene inside a cusped jharokha arch: sunrise, an open book, a diya and coins.
const ARCH = 'M40 212V112Q40 92 61 89Q63 65 92 61Q98 39 129 39Q147 17 180 12Q213 17 231 39Q262 39 268 61Q297 65 299 89Q320 92 320 112V212Z'

export const HeroArt = () => (
  <svg className="hero-art" viewBox="0 0 360 220" aria-hidden="true">
    <path className="arch" d={ARCH} />
    <path className="arch-trim" d={ARCH} transform="translate(180 118) scale(0.92) translate(-180 -118)" />
    <g className="sunrise">
      {[-75, -50, -25, 0, 25, 50, 75].map((angle) => (
        <path key={angle} className="ray" d="M0 -56C7 -66 7 -78 0 -88C-7 -78 -7 -66 0 -56Z" transform={`translate(180 150) rotate(${angle})`} />
      ))}
      <circle className="sun" cx="180" cy="150" r="48" />
    </g>
    <path className="ground" d="M40 184C95 170 130 186 180 190C232 186 268 170 320 184V212H40Z" />
    <g className="book">
      <path className="cover" d="M84 146V200C116 189 150 191 180 208C210 191 244 189 276 200V146C244 135 210 137 180 154C150 137 116 135 84 146Z" />
      <path className="page" d="M180 150C152 132 120 132 92 141V191C120 182 152 183 180 199Z" />
      <path className="page" d="M180 150C208 132 240 132 268 141V191C240 182 208 183 180 199Z" />
      <path className="spine" d="M180 150V199" />
      <text x="136" y="172">अ आ</text>
      <text x="224" y="172">क ख</text>
    </g>
    <g transform="translate(36 168)">
      <g className="kindle">
        <path d="M24 0C33 11 33 22 24 26C15 22 15 11 24 0Z" fill="var(--marigold)" />
        <path d="M24 9C28 15 28 21 24 23C20 21 20 15 24 9Z" fill="#ffd86b" />
      </g>
      <path className="lamp" d="M2 26C7 39 15 44 24 44S41 39 46 26C38 30 31 31 24 31S10 30 2 26Z" />
    </g>
    <g className="coins" transform="translate(276 176)">
      {[24, 16, 8].map((y) => <path key={y} d={`M4 ${y}v7c0 4 9 7 20 7s20-3 20-7v-7`} />)}
      <ellipse cx="24" cy="8" rx="20" ry="7" />
      <text x="24" y="12">₹</text>
    </g>
  </svg>
)

const Line = ({ children }) => (
  <svg className="line-icon" viewBox="0 0 24 24" aria-hidden="true">{children}</svg>
)

export const BookIcon = () => (
  <Line><path d="M12 6.5C9.5 4.8 6.5 4.6 3.5 5.5v13c3-.9 6-.7 8.5 1 2.5-1.7 5.5-1.9 8.5-1v-13c-3-.9-6-.7-8.5 1ZM12 6.5v13" /></Line>
)
export const PencilIcon = () => (
  <Line><path d="M4 20l1.2-4.5L16 4.7a2 2 0 0 1 2.8 0l.5.5a2 2 0 0 1 0 2.8L8.5 18.8ZM14 6.7l3.3 3.3M4 20h16" /></Line>
)
export const CoinsIcon = () => (
  <Line>
    <ellipse cx="12" cy="6.5" rx="7" ry="2.8" />
    <path d="M5 6.5v11c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-11M5 12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8" />
  </Line>
)
