/**
 * Visual tokens aligned with Flutter `FannyPalette` / `FannyStyles`
 * (`lib/src/ui/fanny_palette.dart`). The HUD sits over the host page, so it
 * uses overlay surface colours (ink / paper), not the page theme.
 *
 * Flutter paints `overlaySurface.withValues(alpha: hudOpacity)` on the bar
 * decoration (not an Opacity wrapper around the chip). Same model here:
 * background alpha + border + shadow. Flutter’s demo scaffold is dark, so
 * 0.62 still reads near-black; over a light host page that wash looks grey,
 * so the painted alpha is denser while keeping the same composition rule.
 */

/** Flutter `UiFlowConfig.hudOpacity` (config mirror). */
export const HUD_OPACITY = 0.62;

/**
 * Painted surface alpha for the bar / tools / recorder. Denser than
 * `HUD_OPACITY` so the chip reads near-black on light host pages the way
 * Flutter’s bar reads over a dark scaffold.
 */
export const HUD_SURFACE_ALPHA = 0.92;

export const HudColors = {
  /** Flutter `overlaySurface` / light `ink`. */
  overlaySurface: '#1A1A1A',
  /** Flutter `overlayForeground` / light `paper`. */
  overlayForeground: '#FFFFFF',
  /** Flutter `highlight` (live ring / progress). */
  highlight: '#2563EB',
  /** Flutter `green` (success). */
  green: '#15803D',
  /** Flutter `warm` (failure). */
  warm: '#B91C1C',
  /** Soft panel above the bar (steps list). */
  stepsSurface: 'rgba(245, 245, 245, 0.92)',
  stepsInk: '#1A1A1A',
  stepsMuted: '#737373',
  line: 'rgba(255, 255, 255, 0.18)',
} as const;

export const HudMetrics = {
  radius: 6,
  radiusCompact: 4,
  barHeight: 44,
  railWidth: 28,
  /** Flutter `_HudBar._hitSize`. */
  hitSize: 32,
  iconSize: 16,
  /** Flutter `UiFlowHud._edgeInset`. */
  edgeInset: 8,
  /** Flutter compact card width (`shortestSide < 600`). */
  cardWidthCompact: 280,
  /** Flutter wide card width. */
  cardWidthWide: 380,
  /** Flutter highlight inflate around the target rect. */
  highlightPad: 4,
  progressHeight: 2,
} as const;
