/** Car des navettes : aplat décoratif. */
export function Car({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 84" className={className} aria-hidden="true" focusable="false">
      <path fill="var(--encre)" d="M6 20C6 10 14 6 24 6H116C134 6 142 16 150 38C156 44 156 50 156 60C156 66 152 68 146 68H14C8 68 6 64 6 58Z" />
      <g fill="var(--eau)">
        <rect x="18" y="18" width="26" height="22" rx="7" />
        <rect x="52" y="18" width="26" height="22" rx="7" />
        <rect x="86" y="18" width="26" height="22" rx="7" />
        <path d="M120 18C130 19 136 28 141 40H120Z" />
      </g>
      <g fill="var(--terre)" stroke="var(--encre)" strokeWidth="6">
        <circle cx="40" cy="68" r="12" />
        <circle cx="120" cy="68" r="12" />
      </g>
    </svg>
  );
}
