// The olive sprig. It is the pamphlet's signature element -- used sparingly there, on the
// back panel and under the name on the cover -- and it marks the admin as the same product
// when it sits in the sidebar. Inherits currentColor so the caller decides: gold on paper,
// whatever the chrome wants on screen.
export function SprigMark({ size = 40, className }) {
  return (
    <svg
      width={size}
      height={size * 1.4}
      viewBox="0 0 40 56"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path d="M20 54 C20 40 20 26 20 4" stroke="currentColor" strokeWidth="0.9" strokeLinecap="round" />
      <path d="M20 10 C15 8 10 10 7 15 C11 16 16 15 20 10Z" stroke="currentColor" strokeWidth="0.8" fill="none" />
      <path d="M20 18 C25 16 30 18 33 23 C29 24 24 23 20 18Z" stroke="currentColor" strokeWidth="0.8" fill="none" />
      <path d="M20 26 C15 24 10 26 7 31 C11 32 16 31 20 26Z" stroke="currentColor" strokeWidth="0.8" fill="none" />
      <path d="M20 34 C25 32 30 34 33 39 C29 40 24 39 20 34Z" stroke="currentColor" strokeWidth="0.8" fill="none" />
    </svg>
  );
}
