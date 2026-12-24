/** Two speech bubbles, one answering the other, make the Z. */
export default function Mark({ size = 34, className = '', first = 'hsl(var(--primary))', second = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="96 96 320 320" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path d="M152 118h208a48 48 0 0 1 40 74.600L204 300c-9 5-19-4-15-13l34-73h-71a48 48 0 0 1 0-96z" fill={first} />
      <path d="M360 394H152a48 48 0 0 1-40-74.600L308 212c9-5 19 4 15 13l-34 73h71a48 48 0 0 1 0 96z" fill={second} />
    </svg>
  );
}
