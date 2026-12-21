/**
 * The drawing of the deposit coin: the lucide `badge-dollar-sign` icon, with the paths of
 * lucide-react 0.487.0 (node_modules/lucide-react/dist/esm/icons/badge-dollar-sign.js), 24 x 24,
 * round caps and joins. Pixi cannot draw a React component, so the paths are copied; they are
 * not changed.
 *
 * Our own colours: a black outline and dollar sign, like the event name next to it, and a solid
 * white badge. Lucide leaves the badge unfilled, but the coin sits on top of the event's name when
 * the name runs to the corner, and an unfilled coin lets the letters under it show through.
 */
const BADGE_PATH =
  "M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z";
const DOLLAR_PATHS = ["M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8", "M12 18V6"];

/** The side of the square the paths are drawn in. */
export const DEPOSIT_COIN_VIEW_BOX = 24;

const STROKE = "#000000";
/** An opaque colour: whatever lies under the coin is hidden. */
export const DEPOSIT_COIN_FILL = "#ffffff";

const STROKE_ATTRS = `stroke="${STROKE}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`;

export const DEPOSIT_COIN_SVG =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${DEPOSIT_COIN_VIEW_BOX} ${DEPOSIT_COIN_VIEW_BOX}">` +
  `<path d="${BADGE_PATH}" fill="${DEPOSIT_COIN_FILL}" ${STROKE_ATTRS}/>` +
  DOLLAR_PATHS.map((d) => `<path d="${d}" fill="none" ${STROKE_ATTRS}/>`).join("") +
  `</svg>`;
