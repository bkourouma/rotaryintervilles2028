// Dessins de la page Daloa : aplats du plan, tous décoratifs.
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

/** Musée des amulettes : un collier et ses pendentifs. */
export function Amulettes({ className }: PropsDessin) {
  return (
    <Dessin cadre="0 0 300 270" className={className}>
      <path fill="none" stroke="var(--encre)" strokeWidth="9" strokeLinecap="round" d="M34 12C30 96 78 158 150 160C222 158 270 96 266 12" />
      <path fill="var(--jaune)" stroke="var(--encre)" strokeWidth="8" strokeLinejoin="round" d="M112 164H188L196 236C182 250 118 250 104 236Z" />
      <path fill="none" stroke="var(--encre)" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" d="M126 184L138 200L150 184L162 200L174 184M120 218H180" />
      <path fill="var(--eau)" stroke="var(--encre)" strokeWidth="8" d="M66 128C86 134 92 160 80 182C62 186 46 172 44 152C43 140 52 128 66 128Z" />
      <path fill="none" stroke="var(--encre)" strokeWidth="6" strokeLinecap="round" d="M66 142C70 152 70 162 68 170" />
      <path fill="var(--eau)" stroke="var(--encre)" strokeWidth="8" d="M234 128C214 134 208 160 220 182C238 186 254 172 256 152C257 140 248 128 234 128Z" />
      <path fill="none" stroke="var(--encre)" strokeWidth="6" strokeLinecap="round" d="M234 142C230 152 230 162 232 170" />
      <circle cx="38" cy="84" r="16" fill="var(--corail)" />
      <circle cx="262" cy="84" r="16" fill="var(--corail)" />
      <circle cx="33" cy="42" r="11" fill="var(--jaune)" />
      <circle cx="267" cy="42" r="11" fill="var(--jaune)" />
    </Dessin>
  );
}

/** Centre artisanal : les chaussures de Daloa. */
export function Sandales({ className }: PropsDessin) {
  const sandale = (
    <>
      <path fill="var(--encre)" d="M58 6C94 2 112 34 108 78C106 104 94 118 96 146C100 190 98 236 62 240C26 242 18 200 24 156C28 126 14 108 12 76C10 38 26 8 58 6Z" />
      <path fill="none" stroke="var(--eau)" strokeWidth="5" strokeLinecap="round" d="M44 206C52 214 68 214 78 206" />
      <path fill="var(--jaune)" d="M56 38C62 36 68 40 68 46C76 66 96 80 116 88C118 100 116 110 110 118C90 108 70 94 60 72C50 94 30 108 10 114C4 106 4 94 8 84C28 78 46 64 52 46C52 42 53 39 56 38Z" />
      <circle cx="60" cy="54" r="6" fill="var(--corail)" />
    </>
  );
  return (
    <Dessin cadre="0 0 290 260" className={className}>
      <g transform="translate(12 12) rotate(-7 60 120)">{sandale}</g>
      <g transform="translate(278 4) scale(-1 1) rotate(-9 60 120)">{sandale}</g>
    </Dessin>
  );
}

/** Tour de ville : la cathédrale et la grande mosquée, stylisées. */
export function Ville({ className }: PropsDessin) {
  return (
    <Dessin cadre="0 0 460 280" className={className}>
      <path fill="none" stroke="var(--encre)" strokeWidth="8" strokeLinecap="round" d="M84 10V52M68 26H100" />
      <path fill="var(--encre)" d="M84 44L118 96V148L196 188V270H34V148H50V96Z" />
      <path fill="var(--jaune)" d="M84 104C94 104 98 112 98 120V142H70V120C70 112 74 104 84 104ZM84 208C98 208 104 220 104 232V270H64V232C64 220 70 208 84 208ZM142 206C150 206 154 212 154 220V240H130V220C130 212 134 206 142 206Z" />
      <path fill="var(--eau)" d="M326 92C330 106 386 122 386 170H266C266 122 322 106 326 92Z" />
      <path fill="var(--eau)" d="M240 164H410V270H240Z" />
      <path fill="var(--encre)" d="M326 196C344 196 352 210 352 226V270H300V226C300 210 308 196 326 196ZM270 200C278 200 282 206 282 214V236H258V214C258 206 262 200 270 200ZM384 200C392 200 396 206 396 214V236H372V214C372 206 376 200 384 200Z" />
      <path fill="var(--eau)" d="M430 40C434 54 446 58 446 72V270H414V72C414 58 426 54 430 40Z" />
      <path fill="none" stroke="var(--encre)" strokeWidth="7" strokeLinecap="round" d="M414 96H446M424 122V140M436 122V140" />
      <path fill="var(--encre)" d="M330 52C318 54 312 64 316 74C320 84 332 86 340 80C330 80 324 72 324 64C324 58 326 54 330 52Z" />
      <path fill="var(--encre)" d="M10 262H450C456 262 456 278 450 278H10C4 278 4 262 10 262Z" />
    </Dessin>
  );
}

/** Le rocher d’Issia et son sanctuaire. */
export function RocherSanctuaire({ className }: PropsDessin) {
  return (
    <Dessin cadre="0 0 400 300" className={className}>
      <path fill="var(--encre)" d="M6 288C10 236 40 214 58 178C76 142 116 112 168 108C226 102 280 116 312 150C346 184 380 226 394 288Z" />
      <path fill="none" stroke="var(--terre)" strokeWidth="7" strokeLinecap="round" d="M88 176C74 204 64 226 60 250M160 134C138 160 128 190 130 222M262 136C286 162 300 192 304 226M206 220C204 240 206 254 210 264" />
      <path fill="none" stroke="var(--encre)" strokeWidth="8" strokeLinecap="round" d="M206 8V48M190 22H222" />
      <path fill="var(--jaune)" d="M206 38L254 78V122H158V78Z" />
      <path fill="var(--encre)" d="M206 78C216 78 222 86 222 96V122H190V96C190 86 196 78 206 78Z" />
    </Dessin>
  );
}

/** Les petits danseurs d’Issia. */
export function Danseurs({ className }: PropsDessin) {
  return (
    <Dessin cadre="0 0 380 280" className={className}>
      <g fill="none" stroke="var(--encre)" strokeWidth="17" strokeLinecap="round" strokeLinejoin="round">
        <path d="M102 100C78 96 62 78 50 44M102 100C128 96 146 80 154 48" />
        <path d="M88 190L58 218L72 262M118 190L144 224L140 264" />
        <path d="M276 100C250 104 236 122 214 116M276 100C302 92 318 72 326 38" />
        <path d="M262 190L252 228L230 260M292 190L326 206L324 246" />
      </g>
      <g fill="var(--encre)">
        <circle cx="102" cy="52" r="25" />
        <circle cx="272" cy="52" r="25" />
        <path d="M84 88C96 82 110 82 122 88L118 152H88ZM258 88C270 82 284 82 296 88L292 152H262Z" />
      </g>
      <path fill="var(--jaune)" d="M86 142H120L150 196L134 190L124 204L112 192L100 206L90 192L76 202L72 190L54 194Z" />
      <path fill="var(--lilas)" d="M260 142H294L326 192L308 190L298 204L286 192L274 206L264 192L250 202L246 190L226 198Z" />
      <path fill="none" stroke="var(--corail)" strokeWidth="9" strokeLinecap="round" d="M80 42C92 34 112 34 124 42M250 42C262 34 282 34 294 42" />
    </Dessin>
  );
}

/** La danse panthère : le masque tacheté. */
export function Panthere({ className }: PropsDessin) {
  return (
    <Dessin cadre="0 0 300 280" className={className}>
      <path fill="var(--jaune)" d="M52 26C74 18 98 28 112 44C136 36 164 36 188 44C202 28 226 18 248 26C262 42 260 70 248 88C264 124 260 176 232 214C212 242 184 264 150 266C116 264 88 242 68 214C40 176 36 124 52 88C40 70 38 42 52 26Z" />
      <g fill="var(--encre)">
        <path d="M64 42C78 40 90 48 98 58C84 64 74 74 66 86C58 74 56 54 64 42ZM236 42C222 40 210 48 202 58C216 64 226 74 234 86C242 74 244 54 236 42Z" />
        <path d="M80 126C98 112 122 120 132 142C112 152 90 148 80 126ZM220 126C202 112 178 120 168 142C188 152 210 148 220 126Z" />
        <path d="M128 180C140 174 160 174 172 180C172 194 160 204 150 206C140 204 128 194 128 180Z" />
        <path d="M144 62C150 58 156 62 156 70S150 84 146 80S140 68 144 62ZM116 80C124 76 130 82 128 90S118 100 114 96S110 84 116 80ZM184 80C176 76 170 82 172 90S182 100 186 96S190 84 184 80ZM62 160C70 158 76 164 74 172S64 182 60 176S56 162 62 160ZM238 160C230 158 224 164 226 172S236 182 240 176S244 162 238 160ZM84 184C92 182 98 188 96 196S86 206 82 200S78 186 84 184ZM216 184C208 182 202 188 204 196S214 206 218 200S222 186 216 184ZM144 106C150 102 158 106 156 114S148 126 144 122S140 110 144 106Z" />
      </g>
      <path fill="none" stroke="var(--encre)" strokeWidth="7" strokeLinecap="round" d="M150 206V224M150 224C142 236 128 238 116 230M150 224C158 236 172 238 184 230" />
      <g fill="var(--eau)">
        <circle cx="108" cy="132" r="7" />
        <circle cx="192" cy="132" r="7" />
      </g>
      <path fill="none" stroke="var(--encre)" strokeWidth="6" strokeLinecap="round" d="M100 200L20 188M102 214L26 226M200 200L280 188M198 214L274 226" />
    </Dessin>
  );
}

/** Une maison du plan : un hôtel de la ville. */
export function Maison({ className }: PropsDessin) {
  return (
    <Dessin cadre="0 0 40 44" className={className}>
      <path d="M20 1C28 10 34 14 38 19C40 22 38 25 35 25V39C35 42 33 44 30 44H10C7 44 5 42 5 39V25C2 25 0 22 2 19C6 14 12 10 20 1Z" />
      <path fill="var(--encre)" d="M20 26C24 26 26 29 26 32V44H14V32C14 29 16 26 20 26Z" />
    </Dessin>
  );
}
