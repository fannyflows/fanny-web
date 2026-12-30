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

/** Flutter `Icons.search`. */
export const iconSearch: Glyph = (doc) =>
  svg(
    doc,
    '<path fill="currentColor" d="M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/>',
  );

/** Flutter `Icons.accessibility_new`. */
export const iconAccessibilityNew: Glyph = (doc) =>
  svg(
    doc,
    '<path fill="currentColor" d="M20.5 6c-2.61.7-5.67 1-8.5 1s-5.89-.3-8.5-1L3 8c1.86.5 4 .83 6 1v13h2v-6h2v6h2V9c2-.17 4.14-.5 6-1l-.5-2zM12 6c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2z"/>',
  );

/** Flutter `Icons.speed`. */
export const iconSpeed: Glyph = (doc) =>
  svg(
    doc,
    '<path fill="currentColor" d="m20.38 8.57-1.23 1.85a8 8 0 0 1-.22 7.58H5.07A8 8 0 0 1 15.58 6.85l1.85-1.23A10 10 0 0 0 3.35 19a2 2 0 0 0 1.72 1h13.85a2 2 0 0 0 1.74-1 10 10 0 0 0-.27-10.44z"/><path fill="currentColor" d="M10.59 15.41a2 2 0 0 0 2.83 0l5.66-8.49-8.49 5.66a2 2 0 0 0 0 2.83z"/>',
  );

/** Flutter `Icons.back_hand_outlined`. */
export const iconBackHand: Glyph = (doc) =>
  svg(
    doc,
    '<path fill="currentColor" d="M21 16c0 4.42-3.58 8-8 8-3.36 0-6.27-2.08-7.44-5.04L3.12 11.5a1.5 1.5 0 0 1 2.68-1.34L7 13V4.5A1.5 1.5 0 0 1 8.5 3 1.5 1.5 0 0 1 10 4.5V12h1V2.5A1.5 1.5 0 0 1 12.5 1 1.5 1.5 0 0 1 14 2.5V12h1V3.5A1.5 1.5 0 0 1 16.5 2 1.5 1.5 0 0 1 18 3.5V12h1V6.5A1.5 1.5 0 0 1 20.5 5 1.5 1.5 0 0 1 22 6.5V16h-1zm-2-1.5V16c0 3.31-2.69 6-6 6s-6-2.69-6-6v-.67l-2.12-4.24.9-.45L9 14.33V16c0 2.21 1.79 4 4 4s4-1.79 4-4v-1.5h2z"/>',
  );

/** Flutter `Icons.filter_center_focus`. */
export const iconFilterCenterFocus: Glyph = (doc) =>
  svg(
    doc,
    '<path fill="currentColor" d="M5 15H3v4c0 1.1.9 2 2 2h4v-2H5v-4zM5 5h4V3H5c-1.1 0-2 .9-2 2v4h2V5zm14-2h-4v2h4v4h2V5c0-1.1-.9-2-2-2zm0 16h-4v2h4c1.1 0 2-.9 2-2v-4h-2v4zM12 9c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z"/>',
  );

export function setIcon(button: HTMLElement, glyph: Glyph): void {
  button.replaceChildren(glyph(button.ownerDocument));
}
