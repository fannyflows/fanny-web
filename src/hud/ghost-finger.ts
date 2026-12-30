/**
 * Ghost finger overlay for Follow / Demo pace, matching Flutter UiFlowGhostOverlay.
 */

import type { UiFlowPace } from '../pace.js';
import { HudColors } from './theme.js';

/** Active when Demo, or Follow with the Tools toggle On. Fast forces off. */
export function ghostFingerActive(
  pace: UiFlowPace,
  showGhostFinger: boolean,
): boolean {
  return pace === 'demo' || (pace === 'follow' && showGhostFinger);
}

export type GhostFingerOverlay = {
  readonly root: HTMLElement;
  showAt(clientX: number, clientY: number): void;
  hide(): void;
  setVisible(visible: boolean): void;
  destroy(): void;
};

/** Full-screen ignore layer: circle at the tap point with a short ripple. */
export function createGhostFingerOverlay(doc: Document): GhostFingerOverlay {
  const root = doc.createElement('div');
  root.dataset.fannyToolChrome = 'ghost';
  root.hidden = true;
  Object.assign(root.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '2147482990',
    pointerEvents: 'none',
  });

  const style = doc.createElement('style');
  style.textContent = `
    .gf-finger {
      position:absolute; width:28px; height:28px; margin:-14px 0 0 -14px;
      border-radius:50%;
      border:2px solid ${HudColors.highlight}59;
      background: ${HudColors.highlight}8C;
      box-shadow: inset 0 0 0 5.25px rgba(255,255,255,0.92);
      opacity:0; transform: scale(0.85);
      transition: opacity 120ms ease, transform 120ms ease;
    }
    .gf-finger.on { opacity:1; transform: scale(1); }
    .gf-ripple {
      position:absolute; width:20px; height:20px; margin:-10px 0 0 -10px;
      border-radius:50%; border:2px solid ${HudColors.highlight};
      opacity:0; pointer-events:none;
    }
    .gf-ripple.go {
      animation: gf-ripple 420ms ease-out forwards;
    }
    @keyframes gf-ripple {
      from { opacity:0.45; transform: scale(1); }
      to { opacity:0; transform: scale(3.8); }
    }
  `;

  const finger = doc.createElement('div');
  finger.className = 'gf-finger';
  finger.dataset.ghostFinger = '';
  const ripple = doc.createElement('div');
  ripple.className = 'gf-ripple';

  root.append(style, ripple, finger);
  doc.body.append(root);

  let visible = false;
  let rippleTimer: ReturnType<typeof setTimeout> | undefined;

  return {
    root,
    showAt(clientX, clientY) {
      if (!visible) return;
      root.hidden = false;
      finger.style.left = `${clientX}px`;
      finger.style.top = `${clientY}px`;
      finger.classList.add('on');
      ripple.style.left = `${clientX}px`;
      ripple.style.top = `${clientY}px`;
      ripple.classList.remove('go');
      // Restart the ripple animation.
      void ripple.offsetWidth;
      ripple.classList.add('go');
      if (rippleTimer) clearTimeout(rippleTimer);
      rippleTimer = setTimeout(() => ripple.classList.remove('go'), 450);
    },
    hide() {
      finger.classList.remove('on');
      ripple.classList.remove('go');
    },
    setVisible(next) {
      visible = next;
      root.hidden = !next;
      if (!next) {
        finger.classList.remove('on');
        ripple.classList.remove('go');
      }
    },
    destroy() {
      if (rippleTimer) clearTimeout(rippleTimer);
      root.remove();
    },
  };
}
