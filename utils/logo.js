// Canvas Go symbol (from the logo kit): a G with an arrow shooting through it.
const G = 'M166.99 52.93A6 6 0 0 1 167.74 61.38L149.74 82.83A6 6 0 0 1 141.28 83.57A58 58 0 1 0 152.37 160H172V176A20 20 0 0 0 178.95 191.15A98 98 0 1 1 166.99 52.93Z';
const ARROW = 'M96 108H184V80A8 8 0 0 1 197.66 74.34L245.66 122.34A8 8 0 0 1 245.66 133.66L197.66 181.66A8 8 0 0 1 184 176V148H96A8 8 0 0 1 91.56 133.34L99.57 128L91.56 122.66A8 8 0 0 1 96 108Z';

// Colours come from CSS (.sct-logo-g / .sct-logo-arrow); without CSS both parts use currentColor.
export function logoSvg(cls = '') {
  return `<svg class="${cls}" viewBox="0 0 256 256" aria-hidden="true" fill="currentColor">` +
    `<path class="sct-logo-g" d="${G}"/><path class="sct-logo-arrow" d="${ARROW}"/></svg>`;
}
