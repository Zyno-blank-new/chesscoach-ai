// Chess piece SVGs — cburnett style (CC BY-SA 3.0, Colin M.L. Burnett)
// White pieces: ivory fill with dark stroke
// Black pieces: dark fill with matching stroke + light detail lines

export const PIECES: Record<string, string> = {

// ─── WHITE PAWN ─────────────────────────────────────────────────────────────
wP: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45">
  <path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03C15.41 27.09 11 31.58 11 39.5H34c0-7.92-4.41-12.41-7.41-13.47C28.06 24.84 29 23.03 29 21c0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
    fill="#f0ead6" stroke="#2d2416" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`,

// ─── BLACK PAWN ─────────────────────────────────────────────────────────────
bP: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45">
  <path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03C15.41 27.09 11 31.58 11 39.5H34c0-7.92-4.41-12.41-7.41-13.47C28.06 24.84 29 23.03 29 21c0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
    fill="#1a1a1a" stroke="#1a1a1a" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`,

// ─── WHITE ROOK ─────────────────────────────────────────────────────────────
wR: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45">
  <g fill="#f0ead6" stroke="#2d2416" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M9 39h27v-3H9v3z"/>
    <path d="M12 36v-4h21v4H12z"/>
    <path d="M11 14V9h4v2h5V9h5v2h5V9h4v5"/>
    <path d="M34 14l-3 3H14l-3-3"/>
    <path d="M31 17v12.5H14V17"/>
    <path d="M31 29.5l1.5 2.5h-20l1.5-2.5"/>
    <path d="M11 14h23"/>
  </g>
</svg>`,

// ─── BLACK ROOK ─────────────────────────────────────────────────────────────
bR: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45">
  <g fill="#1a1a1a" stroke="#1a1a1a" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M9 39h27v-3H9v3z"/>
    <path d="M12 36v-4h21v4H12z"/>
    <path d="M11 14V9h4v2h5V9h5v2h5V9h4v5"/>
    <path d="M34 14l-3 3H14l-3-3"/>
    <path d="M31 17v12.5H14V17"/>
    <path d="M31 29.5l1.5 2.5h-20l1.5-2.5"/>
    <path d="M11 14h23"/>
  </g>
  <g fill="none" stroke="#b0a090" stroke-width="1" stroke-linecap="round">
    <path d="M12 36v-4h21v4M31 17v12.5H14V17M34 14l-3 3H14l-3-3M11 14h23"/>
  </g>
</svg>`,

// ─── WHITE KNIGHT ───────────────────────────────────────────────────────────
wN: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45">
  <g fill="none" stroke="#2d2416" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M22 10C32.5 11 38.5 18 38 29L15 29C15 20 25 13.5 23 10z" fill="#f0ead6"/>
    <path d="M24 18C24.38 20.91 18.45 25.37 16 27C13 29 13.18 31.34 11 31C9.958 30.06 12.41 27.96 11 28C10 28 11.19 29.23 10 30C9 30 5.997 31 6 26C6 24 12 14 12 14C12 14 13.89 12.1 14 10.5C13.27 9.506 13.5 8.5 13.5 7.5C14.5 6.5 16.5 10 16.5 10L18.5 10C18.5 10 19.28 8.008 21 7C22 7 22 10 22 10" fill="#f0ead6"/>
    <path d="M9 39h27v-3H9v3z" fill="#f0ead6"/>
    <path d="M12 36v-4h21v4H12z" fill="#f0ead6"/>
    <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" fill="#f0ead6"/>
  </g>
  <circle cx="9.5" cy="25.5" r="0.5" fill="#2d2416" stroke="#2d2416"/>
  <ellipse cx="14.5" cy="15.5" rx="0.5" ry="1.5" fill="#2d2416" transform="matrix(0.866,0.5,-0.5,0.866,9.693,-5.173)"/>
</svg>`,

// ─── BLACK KNIGHT ───────────────────────────────────────────────────────────
bN: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45">
  <g stroke="#1a1a1a" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M22 10C32.5 11 38.5 18 38 29L15 29C15 20 25 13.5 23 10z" fill="#1a1a1a"/>
    <path d="M24 18C24.38 20.91 18.45 25.37 16 27C13 29 13.18 31.34 11 31C9.958 30.06 12.41 27.96 11 28C10 28 11.19 29.23 10 30C9 30 5.997 31 6 26C6 24 12 14 12 14C12 14 13.89 12.1 14 10.5C13.27 9.506 13.5 8.5 13.5 7.5C14.5 6.5 16.5 10 16.5 10L18.5 10C18.5 10 19.28 8.008 21 7C22 7 22 10 22 10" fill="#1a1a1a"/>
    <path d="M9 39h27v-3H9v3z" fill="#1a1a1a"/>
    <path d="M12 36v-4h21v4H12z" fill="#1a1a1a"/>
    <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" fill="#1a1a1a"/>
  </g>
  <g fill="none" stroke="#b0a090" stroke-width="1" stroke-linecap="round">
    <path d="M24 18C24.38 20.91 18.45 25.37 16 27"/>
  </g>
  <circle cx="9.5" cy="25.5" r="0.5" fill="#c8b89a" stroke="#c8b89a"/>
</svg>`,

// ─── WHITE BISHOP ───────────────────────────────────────────────────────────
wB: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45">
  <g fill="none" stroke="#2d2416" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="22.5" cy="8" r="2.5" fill="#f0ead6"/>
    <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" fill="#f0ead6" stroke-linecap="butt"/>
    <path d="M9 36c3.39-.97 18.11-.97 21.5 0l2.5-2.5c-3.41.97-17.09.97-20.5 0L9 36z" fill="#f0ead6" stroke-linecap="butt"/>
    <path d="M9 39h27v-3H9v3z" fill="#f0ead6"/>
    <path d="M17.5 26h10M15 30h15M22.5 15.5v5M20 18h5" stroke-linejoin="miter"/>
  </g>
</svg>`,

// ─── BLACK BISHOP ───────────────────────────────────────────────────────────
bB: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45">
  <g stroke="#1a1a1a" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="22.5" cy="8" r="2.5" fill="#1a1a1a"/>
    <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" fill="#1a1a1a" stroke-linecap="butt"/>
    <path d="M9 36c3.39-.97 18.11-.97 21.5 0l2.5-2.5c-3.41.97-17.09.97-20.5 0L9 36z" fill="#1a1a1a" stroke-linecap="butt"/>
    <path d="M9 39h27v-3H9v3z" fill="#1a1a1a"/>
  </g>
  <g fill="none" stroke="#b0a090" stroke-width="1" stroke-linecap="round">
    <path d="M17.5 26h10M15 30h15M22.5 15.5v5M20 18h5" stroke-linejoin="miter"/>
  </g>
</svg>`,

// ─── WHITE QUEEN ────────────────────────────────────────────────────────────
wQ: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45">
  <g fill="#f0ead6" stroke="#2d2416" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="6"    cy="12"  r="2.75"/>
    <circle cx="14"   cy="9"   r="2.75"/>
    <circle cx="22.5" cy="8"   r="2.75"/>
    <circle cx="31"   cy="9"   r="2.75"/>
    <circle cx="39"   cy="12"  r="2.75"/>
    <path d="M9 26c8.5-8.5 15.5-8.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5z" stroke-linecap="butt"/>
    <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5 1.5-18.5 1.5-27 0z" stroke-linecap="butt"/>
    <path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c4-1.5 17-1.5 21 0" stroke-linejoin="miter"/>
  </g>
</svg>`,

// ─── BLACK QUEEN ────────────────────────────────────────────────────────────
bQ: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45">
  <g fill="#1a1a1a" stroke="#1a1a1a" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="6"    cy="12"  r="2.75"/>
    <circle cx="14"   cy="9"   r="2.75"/>
    <circle cx="22.5" cy="8"   r="2.75"/>
    <circle cx="31"   cy="9"   r="2.75"/>
    <circle cx="39"   cy="12"  r="2.75"/>
    <path d="M9 26c8.5-8.5 15.5-8.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5z" stroke-linecap="butt"/>
    <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5 1.5-18.5 1.5-27 0z" stroke-linecap="butt"/>
  </g>
  <g fill="none" stroke="#b0a090" stroke-width="1" stroke-linecap="round">
    <path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c4-1.5 17-1.5 21 0" stroke-linejoin="miter"/>
  </g>
</svg>`,

// ─── WHITE KING ─────────────────────────────────────────────────────────────
wK: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45">
  <g fill="none" stroke="#2d2416" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M22.5 11.63V6M20 8h5" stroke-linejoin="miter"/>
    <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" fill="#f0ead6" stroke-linecap="butt" stroke-linejoin="miter"/>
    <path d="M12.5 37c0-5.5 2.5-6 2.5-10.5C15 22 13 21 13 18c0-2.5 2.5-4 9.5-4s9.5 1.5 9.5 4c0 3-2 4-2 8.5 0 4.5 2.5 5 2.5 10.5" fill="#f0ead6" stroke-linecap="butt"/>
    <path d="M9 39h27v-3H9v3z" fill="#f0ead6"/>
    <path d="M12 36v-4h21v4H12z" fill="#f0ead6"/>
    <path d="M12.5 37h20"/>
  </g>
</svg>`,

// ─── BLACK KING ─────────────────────────────────────────────────────────────
bK: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45">
  <g stroke="#1a1a1a" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M22.5 11.63V6M20 8h5" stroke="#b0a090" fill="none" stroke-linejoin="miter"/>
    <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" fill="#1a1a1a" stroke-linecap="butt" stroke-linejoin="miter"/>
    <path d="M12.5 37c0-5.5 2.5-6 2.5-10.5C15 22 13 21 13 18c0-2.5 2.5-4 9.5-4s9.5 1.5 9.5 4c0 3-2 4-2 8.5 0 4.5 2.5 5 2.5 10.5" fill="#1a1a1a" stroke-linecap="butt"/>
    <path d="M9 39h27v-3H9v3z" fill="#1a1a1a"/>
    <path d="M12 36v-4h21v4H12z" fill="#1a1a1a"/>
    <path d="M12.5 37h20"/>
  </g>
  <g fill="none" stroke="#b0a090" stroke-width="1" stroke-linecap="round">
    <path d="M12.5 37h20"/>
    <path d="M12 36v-4h21v4"/>
  </g>
</svg>`,

}

export function getPieceSVGDataURL(piece: { color: string; type: string } | null | false): string {
  if (!piece) return ''
  const key = `${piece.color}${piece.type.toUpperCase()}`
  const svg = PIECES[key]
  if (!svg) return ''
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
