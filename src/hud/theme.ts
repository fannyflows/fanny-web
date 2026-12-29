/**
 * Visual tokens aligned with Flutter `FannyPalette` / `FannyStyles`
 * (`lib/src/ui/fanny_palette.dart`). The HUD sits over the host page, so it
 * uses overlay surface colours (ink / paper), not the page theme.
 */

export const HUD_OPACITY = 0.62;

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
  edgeInset: 8,
  cardWidthCompact: 280,
  cardWidthWide: 380,
  progressHeight: 2,
} as const;
