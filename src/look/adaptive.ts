// Adaptive resolution: keeps the walk near the display's frame rate by
// trading pixels for time. Every second it looks at how long frames took; if
// they ran slow it lowers the render resolution (pixels cost the most on
// high-DPI laptop screens, where the canvas is four times the window), and when
// there is headroom again it creeps back up. Once it is down to one device
// pixel per CSS pixel it turns off ambient occlusion, the most expensive
// effect, before going lower still.
//
// ?res=fixed turns it off; ?fps shows frame time and resolution on screen.

export interface Adaptive {
  /** Call once a frame. */
  tick(): void;
  /** Current fraction of the tier's pixel ratio. */
  readonly scale: number;
}

export function createAdaptive(opts: {
  basePixelRatio: number;
  apply(pixelRatio: number): void;
  /** Drop the next most expensive effect; returns false when nothing is left to drop. */
  shed(): boolean;
  enabled: boolean;
  /** Lowest pixel ratio to go to (default 0.65). */
  floor?: number;
}): Adaptive {
  // Never go below ~0.65 device pixels per CSS pixel; it gets too soft.
  const minScale = Math.min(1, (opts.floor ?? 0.65) / opts.basePixelRatio);
  // Where to stop and shed effects first.
  const shedAt = Math.min(1, Math.max(minScale, 1 / opts.basePixelRatio));
  let scale = 1;
  let shedAll = false;
  let acc = 0, n = 0, warm = 2.5, good = 0, cooldown = 0, lastRaise = -1e9, clock = 0, last = 0;
  // Treat 50 fps or better as fine, whatever the display's refresh rate.
  const SLOW = 1 / 48, FAST = 1 / 56;

  const hud = new URLSearchParams(location.search).has('fps') ? document.createElement('div') : null;
  if (hud) {
    hud.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:50;font:12px/1.3 monospace;color:#fff;background:rgba(0,0,0,.55);padding:4px 6px;border-radius:4px;pointer-events:none';
    document.body.appendChild(hud);
  }

  return {
    get scale() { return scale; },
    tick() {
      // Wall-clock time between frames: what the viewer actually sees.
      const now = performance.now() / 1000;
      const dt = last ? now - last : 0;
      last = now;
      clock += dt;
      if (warm > 0) { warm -= dt; return; }
      if (dt > 0.5) return; // a hitch (shader compile, tab switch), not a trend
      acc += dt; n++;
      if (acc < 1) return;
      const avg = acc / n;
      acc = 0; n = 0;
      if (hud) hud.textContent = `${(avg * 1000).toFixed(1)} ms  ${Math.round(1 / avg)} fps  res ${(opts.basePixelRatio * scale).toFixed(2)}x`;
      if (!opts.enabled) return;
      if (cooldown > 0) { cooldown--; return; }
      if (avg > SLOW) {
        good = 0;
        const floor = shedAll ? minScale : shedAt;
        if (scale > floor + 1e-3) {
          // Frame time scales roughly with pixel count, the square of the scale.
          scale = Math.max(floor, scale * Math.min(0.95, Math.max(0.7, Math.sqrt(SLOW / avg))));
          opts.apply(opts.basePixelRatio * scale);
        } else if (!shedAll) {
          if (!opts.shed()) shedAll = true;
        } else {
          return;
        }
        // Raised a moment ago and slow again: that step up was too far; wait longer before the next.
        cooldown = clock - lastRaise < 4 ? 20 : 1;
      } else if (avg < FAST && scale < 1) {
        if (++good >= 4) {
          good = 0;
          scale = Math.min(1, scale * 1.1);
          lastRaise = clock;
          opts.apply(opts.basePixelRatio * scale);
          cooldown = 1;
        }
      } else {
        good = 0;
      }
    },
  };
}
