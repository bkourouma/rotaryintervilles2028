// Dessins propres à la page partenaires, dans la langue des illustrations du plan.
// Décoratifs, donc masqués aux lecteurs d’écran.

/** Table ronde et ses 8 places. */
export function TableHonneur({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 240" className={className} aria-hidden="true" focusable="false">
      <g fill="var(--encre)">
        {Array.from({ length: 8 }, (_, rang) => (
          <circle key={rang} cx="120" cy="24" r="22" transform={`rotate(${rang * 45} 120 120)`} />
        ))}
      </g>
      <circle cx="120" cy="120" r="66" fill="var(--eau)" stroke="var(--encre)" strokeWidth="8" />
      <circle cx="120" cy="120" r="22" fill="var(--jaune)" />
    </svg>
  );
}

/** Stand du Village : auvent festonné, comptoir et fanion. */
export function Stand({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 280 240" className={className} aria-hidden="true" focusable="false">
      <path fill="var(--eau)" d="M40 96H240V214H40Z" />
      <path fill="var(--jaune)" d="M40 156H240V214H40Z" />
      <g fill="none" stroke="var(--encre)" strokeWidth="9" strokeLinecap="round">
        <path d="M40 90V224M240 90V224M24 156H256M140 44V14" />
      </g>
      <path fill="var(--encre)" d="M140 12L188 24L140 38Z" />
      <path
        fill="var(--encre)"
        d="M22 92L60 44H220L258 92C258 106 246 116 232 116C218 116 209 108 209 96C209 108 198 116 183 116C169 116 163 108 163 96C163 108 154 116 140 116C126 116 117 108 117 96C117 108 108 116 94 116C80 116 71 108 71 96C71 108 62 116 48 116C34 116 22 106 22 92Z"
      />
      <circle cx="102" cy="142" r="14" fill="var(--encre)" />
      <circle cx="176" cy="140" r="16" fill="var(--encre)" />
    </svg>
  );
}
