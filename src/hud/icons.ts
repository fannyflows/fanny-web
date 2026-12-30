/**
 * Material-style glyphs matching Flutter `Icons.*` used by `UiFlowHud`.
 * Inline SVG keeps the Shadow DOM free of icon fonts.
 */

const NS = 'http://www.w3.org/2000/svg';

type Glyph = (doc: Document) => SVGSVGElement;

function svg(
  doc: Document,
  paths: string,
  viewBox = '0 0 24 24',
): SVGSVGElement {
  const el = doc.createElementNS(NS, 'svg');
  el.setAttribute('viewBox', viewBox);
  el.setAttribute('width', '16');
  el.setAttribute('height', '16');
  el.setAttribute('aria-hidden', 'true');
  el.setAttribute('focusable', 'false');
  el.innerHTML = paths;
  return el;
}

/** Flutter `Icons.tune`. */
export const iconTune: Glyph = (doc) =>
  svg(
    doc,
    '<path fill="currentColor" d="M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6zm-6 4h2V3H9v10z"/>',
  );

/** Flutter `Icons.pause_rounded`. */
export const iconPause: Glyph = (doc) =>
  svg(
    doc,
    '<path fill="currentColor" d="M8 6c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1s1-.45 1-1V7c0-.55-.45-1-1-1zm8 0c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1s1-.45 1-1V7c0-.55-.45-1-1-1z"/>',
  );

/** Flutter `Icons.play_arrow_rounded`. */
export const iconPlay: Glyph = (doc) =>
  svg(
    doc,
    '<path fill="currentColor" d="M8 6.82v10.36c0 .79.87 1.27 1.54.84l8.14-5.18c.62-.39.62-1.29 0-1.69L9.54 5.98C8.87 5.55 8 6.03 8 6.82z"/>',
  );

/** Flutter `Icons.stop_circle_outlined`. */
export const iconStop: Glyph = (doc) =>
  svg(
    doc,
    '<path fill="currentColor" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm-2-5h4c.55 0 1-.45 1-1V9c0-.55-.45-1-1-1h-4c-.55 0-1 .45-1 1v5c0 .55.45 1 1 1z"/>',
  );

/** Web-only Step — Material `Icons.skip_next`. */
export const iconStep: Glyph = (doc) =>
  svg(
    doc,
    '<path fill="currentColor" d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/>',
  );

/** Flutter `Icons.expand_more`. */
export const iconExpandMore: Glyph = (doc) =>
  svg(
    doc,
    '<path fill="currentColor" d="M16.59 8.59 12 13.17 7.41 8.59 6 10l6 6 6-6z"/>',
  );

/** Flutter `Icons.expand_less`. */
export const iconExpandLess: Glyph = (doc) =>
  svg(
    doc,
    '<path fill="currentColor" d="m12 8-6 6 1.41 1.41L12 10.83l4.59 4.58L18 14z"/>',
  );

/** Flutter `Icons.close`. */
export const iconClose: Glyph = (doc) =>
  svg(
    doc,
    '<path fill="currentColor" d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>',
  );

/** Flutter `Icons.circle` / status. */
export const iconCircle: Glyph = (doc) =>
  svg(doc, '<circle cx="12" cy="12" r="5" fill="currentColor"/>');

/** Flutter `Icons.refresh`. */
export const iconRefresh: Glyph = (doc) =>
  svg(
    doc,
    '<path fill="currentColor" d="M17.65 6.35A7.95 7.95 0 0 0 12 4V1L7 6l5 5V7a5 5 0 1 1-5 5H5a7 7 0 1 0 12.65-5.65z"/>',
  );

/** Flutter `Icons.assessment_outlined`. */
export const iconAssessment: Glyph = (doc) =>
  svg(
    doc,
    '<path fill="currentColor" d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V5h14v14zM7 10h2v7H7zm4-3h2v10h-2zm4 6h2v4h-2z"/>',
  );

/** Flutter `Icons.more_horiz`. */
export const iconMore: Glyph = (doc) =>
  svg(
    doc,
    '<path fill="currentColor" d="M6 10c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm12 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm-6 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/>',
  );

/** Flutter `Icons.replay`. */
export const iconReplay: Glyph = (doc) =>
  svg(
    doc,
    '<path fill="currentColor" d="M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z"/>',
  );

/** Flutter `Icons.check`. */
export const iconCheck: Glyph = (doc) =>
  svg(
    doc,
    '<path fill="currentColor" d="M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/>',
  );

export function setIcon(button: HTMLElement, glyph: Glyph): void {
  button.replaceChildren(glyph(button.ownerDocument));
}
