/**
 * The Zordia mark, redrawn inside the app: one continuous ribbon that folds
 * back on itself, lit from the top left, with the ring that keeps it legible
 * on dark surfaces. Size comes from the `size` prop so it stays crisp.
 */
export default function Logo({ size = 40, wordmark = false }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="زورديا">
        <defs>
          <linearGradient id="zg" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#9b7bff" />
            <stop offset="0.55" stopColor="#7c4dff" />
            <stop offset="1" stopColor="#22d3ee" />
          </linearGradient>
          <linearGradient id="zs" x1="16" y1="12" x2="44" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.35" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="18" fill="#12121c" stroke="url(#zg)" strokeWidth="2.5" />
        <path d="M20 22h24L24 42h24" fill="none" stroke="url(#zg)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M20 22h24L24 42h24" fill="none" stroke="url(#zs)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="44" cy="20" r="3.2" fill="#22d3ee" />
      </svg>
      {wordmark && <span style={{ fontSize: 20, fontWeight: 900, letterSpacing: '-0.01em' }}>زورديا</span>}
    </span>
  );
}
