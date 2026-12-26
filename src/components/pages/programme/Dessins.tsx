// Dessins de la page Programme : aplats du plan, tous décoratifs.
import type { ReactNode } from "react";

interface PropsDessin {
  className?: string;
}

function Dessin({ cadre, className, children }: PropsDessin & { cadre: string; children: ReactNode }) {
  return (
    <svg viewBox={cadre} className={className} aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

const PLUMES = ["var(--terre)", "var(--eau)", "var(--lilas)"];

/** La Grande Caravane : le camion podium, ses enceintes et son tambour. */
export function CamionPodium({ className }: PropsDessin) {
  return (
    <Dessin cadre="0 0 460 290" className={className}>
      <path fill="none" stroke="var(--encre)" strokeWidth="9" strokeLinecap="round" d="M34 208V60M296 208V60" />
      <path fill="var(--encre)" d="M14 34C100 18 230 18 316 34C324 36 326 44 322 52L316 66C230 54 100 54 14 66L8 52C4 44 6 36 14 34Z" />
      {[0, 1, 2, 3, 4, 5].map((rang) => (
        <path
          key={rang}
          fill={PLUMES[rang % 3]}
          d={`M${40 + rang * 43} ${64 - (rang === 0 || rang === 5 ? 0 : 4)}h34l-17 30z`}
        />
      ))}
      <path fill="var(--encre)" d="M54 118C54 112 58 108 64 108H104C110 108 114 112 114 118V208H54Z" />
      <circle cx="84" cy="132" r="13" fill="var(--eau)" />
      <circle cx="84" cy="176" r="21" fill="var(--eau)" />
      <circle cx="84" cy="176" r="8" fill="var(--encre)" />
      <path fill="var(--terre)" d="M142 146H218V200C218 208 142 208 142 200Z" />
      <ellipse cx="180" cy="146" rx="38" ry="12" fill="var(--eau)" />
      <path fill="none" stroke="var(--encre)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" d="M146 162L163 198L180 164L197 198L214 162M168 142L142 112M194 142L222 108" />
      <path fill="var(--encre)" d="M240 150C240 145 243 142 248 142H276C281 142 284 145 284 150V208H240Z" />
      <circle cx="262" cy="176" r="15" fill="var(--eau)" />
      <circle cx="262" cy="176" r="5" fill="var(--encre)" />
      <path fill="var(--encre)" d="M322 106H372C388 106 398 114 405 128L430 176C440 182 446 190 446 202V232H322Z" />
      <path fill="var(--eau)" d="M344 124H370C378 124 384 128 388 136L406 172H344Z" />
      <rect x="10" y="204" width="438" height="36" rx="14" fill="var(--encre)" />
      {[92, 366].map((x) => (
        <g key={x}>
          <circle cx={x} cy="246" r="34" fill="var(--encre)" />
          <circle cx={x} cy="246" r="14" fill="var(--eau)" />
        </g>
      ))}
    </Dessin>
  );
}

/** Prestations du terroir : le tambour du cocktail de bienvenue. Se lit sur l’encre. */
export function Tambour({ className }: PropsDessin) {
  return (
    <Dessin cadre="0 0 200 270" className={className}>
      <path fill="var(--jaune)" d="M12 44C16 108 48 146 70 160C66 196 56 226 46 252C62 270 138 270 154 252C144 226 134 196 130 160C152 146 184 108 188 44Z" />
      <ellipse cx="100" cy="42" rx="88" ry="30" fill="var(--eau)" />
      <path fill="none" stroke="var(--encre)" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" d="M20 74L44 128L62 86L82 148L100 90L118 148L138 86L156 128L180 74" />
      <path fill="none" stroke="var(--encre)" strokeWidth="7" strokeLinecap="round" d="M74 176C90 182 110 182 126 176M64 222C86 230 114 230 136 222" />
    </Dessin>
  );
}

/** Distinctions et trophées du Dîner Gala. Se lit sur l’encre. */
export function Trophee({ className }: PropsDessin) {
  return (
    <Dessin cadre="0 0 240 290" className={className}>
      <path fill="none" stroke="var(--jaune)" strokeWidth="14" strokeLinecap="round" d="M64 74C20 60 10 92 28 118C40 136 58 144 78 144M176 74C220 60 230 92 212 118C200 136 182 144 162 144" />
      <path fill="var(--jaune)" d="M56 50H184C188 118 168 164 136 178C132 196 134 210 140 222H100C106 210 108 196 104 178C72 164 52 118 56 50Z" />
      <path fill="var(--eau)" d="M74 222H166C174 222 178 228 178 234V262H62V234C62 228 66 222 74 222Z" />
      <path fill="var(--encre)" d="M120 78L130 100L154 102L136 118L142 142L120 129L98 142L104 118L86 102L110 100Z" />
      <path fill="var(--eau)" d="M34 14L39 26L51 31L39 36L34 48L29 36L17 31L29 26ZM206 6L212 20L226 26L212 32L206 46L200 32L186 26L200 20Z" />
    </Dessin>
  );
}

/** Festival de grillades. Se lit sur le jaune. */
export function Grillades({ className }: PropsDessin) {
  return (
    <Dessin cadre="0 0 400 320" className={className}>
      <path fill="none" stroke="var(--encre)" strokeWidth="9" strokeLinecap="round" d="M128 92C108 72 146 56 128 30M200 84C178 62 220 42 200 10M272 92C252 72 290 56 272 30" />
      <path fill="none" stroke="var(--encre)" strokeWidth="13" strokeLinecap="round" d="M112 224L84 308M288 224L316 308M100 268H300" />
      <path fill="var(--encre)" d="M42 158H358C356 212 292 244 200 244C108 244 44 212 42 158Z" />
      <path fill="none" stroke="var(--eau)" strokeWidth="7" strokeLinecap="round" d="M92 190C108 208 132 218 158 222" />
      <path fill="none" stroke="var(--encre)" strokeWidth="7" strokeLinecap="round" d="M10 134H390" />
      <g>
        <rect x="66" y="112" width="42" height="42" rx="14" fill="var(--corail)" />
        <rect x="114" y="115" width="34" height="36" rx="16" fill="var(--terre)" />
        <rect x="154" y="112" width="42" height="42" rx="14" fill="var(--corail)" />
        <rect x="202" y="115" width="34" height="36" rx="16" fill="var(--eau)" />
        <rect x="242" y="112" width="42" height="42" rx="14" fill="var(--corail)" />
        <rect x="290" y="115" width="34" height="36" rx="16" fill="var(--terre)" />
      </g>
    </Dessin>
  );
}

/** Le car des délégations, qui repart. */
export function Car({ className }: PropsDessin) {
  return (
    <Dessin cadre="0 0 460 240" className={className}>
      <path fill="var(--encre)" d="M92 40C92 26 104 18 118 18H330C344 18 352 26 354 40Z" />
      <path fill="var(--terre)" d="M52 34H410C430 34 442 46 442 66V184C442 192 436 198 428 198H28C18 198 12 192 12 182V146C12 136 14 130 18 120L34 52C38 40 42 34 52 34Z" />
      <path fill="var(--encre)" d="M58 56H112V120H34L46 68C48 60 52 56 58 56Z" />
      <path fill="var(--encre)" d="M130 56H200V120H130ZM216 56H286V120H216ZM302 56H372V120H302ZM388 56H410C418 56 422 60 422 68V120H388Z" />
      <path fill="none" stroke="var(--jaune)" strokeWidth="11" strokeLinecap="round" d="M44 148H420" />
      <circle cx="28" cy="172" r="9" fill="var(--jaune)" />
      {[106, 348].map((x) => (
        <g key={x}>
          <circle cx={x} cy="198" r="34" fill="var(--encre)" />
          <circle cx={x} cy="198" r="14" fill="var(--eau)" />
        </g>
      ))}
    </Dessin>
  );
}

/** Les stands du Village des Intervilles. Se lit sur le jaune. */
export function Paillotes({ className }: PropsDessin) {
  return (
    <Dessin cadre="0 0 620 300" className={className}>
      <path fill="none" stroke="var(--encre)" strokeWidth="10" strokeLinecap="round" d="M52 282V146M184 282V146M436 282V160M568 282V160" />
      <path fill="var(--terre)" d="M118 34C140 74 178 112 224 140C228 150 220 158 210 156C190 166 172 166 156 156C140 168 100 168 82 156C64 168 44 166 26 156C14 158 8 150 12 140C58 112 96 74 118 34Z" />
      <path fill="none" stroke="var(--encre)" strokeWidth="6" strokeLinecap="round" d="M118 66C112 92 100 112 84 130M120 70C126 96 138 114 156 130" />
      <path fill="var(--lilas)" d="M502 50C524 90 562 128 608 156C612 166 604 174 594 172C574 182 556 182 540 172C524 184 484 184 466 172C448 184 428 182 410 172C398 174 392 166 396 156C442 128 480 90 502 50Z" />
      <path fill="none" stroke="var(--encre)" strokeWidth="6" strokeLinecap="round" d="M502 82C496 108 484 128 468 146M504 86C510 112 522 130 540 146" />
      <path fill="none" stroke="var(--encre)" strokeWidth="13" strokeLinecap="round" d="M226 282V132M394 282V132" />
      <path fill="var(--encre)" d="M310 4C334 54 378 94 432 122C438 134 428 144 416 140C396 152 374 152 356 140C338 154 282 154 264 140C246 152 224 152 204 140C192 144 182 134 188 122C242 94 286 54 310 4Z" />
      <path fill="none" stroke="var(--jaune)" strokeWidth="6" strokeLinecap="round" d="M308 44C300 74 284 98 264 116M312 44C320 74 336 98 356 116" />
      <path fill="var(--encre)" d="M22 214H212V236H22ZM408 222H598V244H408Z" />
      <path fill="var(--eau)" d="M212 206H408V282H212Z" />
      <path fill="var(--encre)" d="M200 194H420V216H200Z" />
      <path fill="var(--jaune)" stroke="var(--encre)" strokeWidth="7" d="M288 194C276 182 280 160 290 148C300 160 304 182 292 194Z" />
      <circle cx="330" cy="176" r="18" fill="var(--corail)" />
      <circle cx="358" cy="180" r="14" fill="var(--terre)" />
      <path fill="var(--encre)" d="M70 214C68 192 78 184 92 184S116 192 114 214ZM136 214V190H170V214ZM446 222V192H474V222ZM492 222C490 204 500 196 514 196S538 204 536 222Z" />
    </Dessin>
  );
}

/** La lune des soirées. */
export function Lune({ className }: PropsDessin) {
  return (
    <Dessin cadre="0 0 60 60" className={className}>
      <path fill="var(--jaune)" d="M36 4C16 6 4 22 8 38C12 54 32 62 48 50C32 50 22 38 24 24C25 15 30 8 36 4Z" />
    </Dessin>
  );
}
