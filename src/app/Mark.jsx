/** The Zordia mark, used at every size: the supplied artwork, never redrawn. */
export default function Mark({ size = 34, className = '' }) {
  return (
    <img src="/icon-192.png" width={size} height={size} alt="" decoding="async"
      className={`shrink-0 rounded-[22%] ${className}`} />
  );
}
