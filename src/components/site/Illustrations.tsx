// Illustrations du plan : aplats dessinés pour le site, distincts de l’emblème officiel.
// Toutes décoratives, donc masquées aux lecteurs d’écran.

interface PropsIllustration {
  className?: string;
}

export function Antilope({ className }: PropsIllustration) {
  return (
    <svg viewBox="30 -20 290 482" className={className} aria-hidden="true" focusable="false">
      <g fill="var(--encre)">
        <path d="M243 122C247 94 231 72 235 45C238 22 252 5 274 -16C260 8 253 26 251 46C249 70 265 92 259 124Z" />
        <path d="M118 300C132 318 136 334 134 352C134 362 138 372 140 384C146 408 148 424 149 440L158 462L134 462L137 440C131 414 124 392 118 366C114 346 104 330 94 314Z" />
        <path d="M228 122C230 96 211 78 211 51C211 28 221 9 241 -14C230 11 226 30 228 50C230 74 247 92 243 124Z" />
        <path d="M243 118C228 108 210 106 196 114C206 130 222 138 240 134Z" />
        <path d="M241 116C258 113 272 122 283 134C293 145 307 150 312 159C316 168 308 176 298 176C284 176 270 174 260 178C253 183 249 190 249 200C250 222 256 242 253 264C251 280 246 292 238 301C234 322 230 342 229 358C232 368 231 376 229 386L228 440L236 462L212 462L215 440C214 416 213 396 212 374C208 368 208 360 210 352C207 334 202 320 196 308C172 317 146 315 122 305C116 326 106 344 100 356C98 364 99 372 101 380C102 402 102 422 102 440L111 462L86 462L89 440C88 420 87 400 83 384C76 376 75 368 78 360C72 342 64 324 59 306C50 282 46 258 52 238C58 222 74 214 94 213C128 210 156 220 184 214C204 208 212 184 218 162C222 144 226 126 241 116Z" />
        <path d="M62 226C46 232 38 252 40 288C38 296 42 306 46 312C52 304 54 296 53 288C54 272 58 256 60 246Z" />
        <path className="antilope-patte" d="M222 276C244 288 268 302 279 317C284 325 281 333 276 341C270 354 268 366 266 376L271 396L249 396L255 375C255 360 256 350 259 340C242 330 226 322 212 312Z" />
      </g>
      <g fill="none" stroke="var(--eau)" strokeWidth="4" strokeLinecap="round">
        <path d="M210 46L228 41M213 60L230 54M218 74L236 67M224 87L241 80M228 100L244 94M234 42L252 38M235 57L251 52M239 71L255 65M243 84L260 78M246 97L261 92" />
        <g strokeWidth="6">
          <path d="M86 230C81 244 81 260 86 274M110 229C105 245 105 264 110 280M134 231C129 247 129 268 134 284M158 233C153 249 153 270 158 286M182 230C178 244 178 262 182 276" />
        </g>
      </g>
      <g fill="var(--eau)">
        <circle cx="273" cy="142" r="5" />
        <circle cx="70" cy="290" r="4" />
        <circle cx="82" cy="304" r="4" />
        <circle cx="70" cy="314" r="4" />
        <circle cx="90" cy="322" r="4" />
      </g>
    </svg>
  );
}

export function Cabosse({ className }: PropsIllustration) {
  return (
    <svg viewBox="0 0 420 430" className={className} aria-hidden="true" focusable="false">
      <path fill="none" stroke="var(--encre)" strokeWidth="16" strokeLinecap="round" d="M150 96C146 66 160 34 190 6" />
      <path fill="var(--encre)" d="M168 52C206 4 296 4 344 44C300 92 214 98 168 52Z" />
      <path fill="none" stroke="var(--terre)" strokeWidth="5" strokeLinecap="round" d="M196 50C236 42 270 42 306 46" />
      <path fill="var(--encre)" d="M146 70C120 26 60 14 12 36C36 82 96 98 146 70Z" />
      <path fill="none" stroke="var(--terre)" strokeWidth="5" strokeLinecap="round" d="M122 62C94 52 68 46 42 46" />
      <path fill="var(--jaune)" d="M148 84C200 88 246 146 246 222C246 306 200 366 154 416C150 420 146 420 142 416C96 366 50 306 50 222C50 146 96 88 148 84Z" />
      <g fill="none" stroke="var(--encre)" strokeWidth="8" strokeLinecap="round">
        <path d="M148 112C150 200 150 290 148 384M126 116C96 160 88 200 90 240C92 296 112 338 130 368M170 116C200 160 208 200 206 240C204 296 184 338 166 368" />
      </g>
      <path fill="var(--jaune)" d="M262 262C318 236 396 262 408 312C416 362 356 408 298 402C244 396 210 358 218 318C222 294 238 274 262 262Z" />
      <path fill="var(--eau)" d="M274 282C318 264 376 284 384 318C390 352 346 384 302 378C262 374 238 346 244 318C247 302 258 290 274 282Z" />
      <g fill="var(--encre)">
        <ellipse cx="282" cy="310" rx="20" ry="13" transform="rotate(-24 282 310)" />
        <ellipse cx="326" cy="302" rx="20" ry="13" transform="rotate(8 326 302)" />
        <ellipse cx="356" cy="328" rx="17" ry="12" transform="rotate(40 356 328)" />
        <ellipse cx="316" cy="336" rx="20" ry="13" transform="rotate(-12 316 336)" />
        <ellipse cx="276" cy="344" rx="17" ry="12" transform="rotate(20 276 344)" />
        <ellipse cx="318" cy="362" rx="18" ry="10" transform="rotate(-6 318 362)" />
      </g>
    </svg>
  );
}

export function ArbreOmbrage({ className }: PropsIllustration) {
  return (
    <svg viewBox="0 0 380 350" className={className} aria-hidden="true" focusable="false">
      <path fill="var(--terre)" d="M14 128C10 82 56 70 88 66C98 16 168 0 210 24C254 2 312 26 320 68C364 72 378 124 344 146C300 168 250 146 200 156C150 166 90 172 50 160C28 154 16 146 14 128Z" />
      <g fill="none" stroke="var(--encre)" strokeLinecap="round">
        <path strokeWidth="20" d="M196 340C190 290 194 250 192 206" />
        <path strokeWidth="11" d="M192 222C176 186 134 168 108 122M193 212C198 176 212 140 214 78M194 240C222 200 262 176 288 116" />
      </g>
      <g fill="none" stroke="var(--encre)" strokeWidth="8" strokeLinecap="round">
        <path d="M66 342C66 316 64 300 66 272M310 342C310 322 308 308 312 288" />
      </g>
      <g fill="var(--encre)">
        <path d="M66 300C40 304 20 290 14 266C42 262 62 276 66 300Z" />
        <path d="M66 282C68 254 86 238 112 238C112 264 94 282 66 282Z" />
        <path d="M311 316C290 318 274 306 270 286C292 284 308 296 311 316Z" />
        <path d="M311 300C314 278 328 266 350 266C350 288 334 302 311 300Z" />
      </g>
    </svg>
  );
}

export function Reins({ className }: PropsIllustration) {
  return (
    <svg viewBox="0 0 340 300" className={className} aria-hidden="true" focusable="false">
      <g fill="none" stroke="var(--encre)" strokeWidth="13" strokeLinecap="round">
        <path d="M112 134C148 134 150 176 150 292M228 134C192 134 190 176 190 292" />
      </g>
      <path fill="var(--jaune)" d="M104 10C46 4 6 64 12 136C18 206 62 250 106 236C138 224 134 190 116 172C98 154 98 122 118 104C142 84 148 16 104 10Z" />
      <path fill="var(--jaune)" d="M236 10C294 4 334 64 328 136C322 206 278 250 234 236C202 224 206 190 224 172C242 154 242 122 222 104C198 84 192 16 236 10Z" />
      <g fill="none" stroke="var(--encre)" strokeWidth="8" strokeLinecap="round">
        <path d="M46 84C38 112 40 148 52 176M294 84C302 112 300 148 288 176" />
      </g>
    </svg>
  );
}

export function RocheElephant({ className }: PropsIllustration) {
  return (
    <svg viewBox="0 0 440 270" className={className} aria-hidden="true" focusable="false">
      <path fill="var(--encre)" d="M4 262C10 236 18 214 22 186C30 112 84 56 162 50C206 46 240 56 262 74C290 38 356 40 380 84C396 114 388 150 390 186C391 212 400 224 416 216C428 228 414 250 392 248C362 246 356 212 352 184C344 192 332 194 320 190C324 216 330 240 336 262L250 262C250 244 246 228 238 214C204 228 158 226 132 212C126 228 124 246 124 262Z" />
      <g fill="none" stroke="var(--eau)" strokeWidth="6" strokeLinecap="round">
        <path d="M274 84C246 104 248 160 280 180C306 168 314 126 304 98M52 176C54 136 76 102 112 86M364 118C370 122 376 122 380 118M364 136C370 140 378 140 384 136M366 154C372 158 380 158 386 154M150 78C170 72 192 72 210 78M30 238C40 232 52 232 62 238" />
      </g>
      <path fill="var(--eau)" d="M340 164C346 188 362 200 380 196C368 190 362 178 360 162Z" />
      <circle cx="342" cy="104" r="5.5" fill="var(--eau)" />
    </svg>
  );
}

export function Singe({ className }: PropsIllustration) {
  return (
    <svg viewBox="0 0 260 380" className={className} aria-hidden="true" focusable="false">
      <path fill="none" stroke="var(--encre)" strokeWidth="12" strokeLinecap="round" d="M176 206C226 208 244 254 218 296C198 330 214 366 240 354C256 344 248 322 234 328" />
      <g fill="var(--encre)">
        <path d="M96 108C130 92 176 112 194 154C206 184 204 214 180 220L92 220C80 220 76 208 88 204L112 200C92 176 84 140 96 108Z" />
        <path d="M58 60C62 30 96 14 124 30C152 46 150 92 124 108C104 120 70 116 56 102C44 90 44 72 58 60Z" />
        <circle cx="140" cy="60" r="13" />
      </g>
      <path fill="none" stroke="var(--encre)" strokeWidth="16" strokeLinecap="round" d="M108 128C84 144 74 160 84 180C92 194 104 198 116 204" />
      <path fill="var(--eau)" d="M60 64C74 52 92 56 96 72C100 90 88 104 70 102C56 100 48 92 50 80C51 72 54 68 60 64Z" />
      <circle cx="78" cy="72" r="5" fill="var(--encre)" />
      <path fill="none" stroke="var(--encre)" strokeWidth="4" strokeLinecap="round" d="M56 88C62 92 68 92 74 88" />
      <path fill="none" stroke="var(--eau)" strokeWidth="6" strokeLinecap="round" d="M134 148C156 150 170 168 172 194" />
    </svg>
  );
}
