import * as THREE from 'three';
import { mat } from '../kit';
import { dress, Figure, Loft } from '../look/figures';

// Horses for the carriages, the sea lions of Seal Rocks and the gulls over them,
// lofted with the same tools as the people. Each faces +z.

type R5 = [x: number, y: number, z: number, wide: number, high: number];
const UP: [number, number, number] = [0, 1, 0];

/** Vertex-coloured material for anything sculpted by hand. */
export const hideMat = () => mat('#fffffe', { vertexColors: true, roughness: 0.7, finish: 'sculpt' });

/** A harnessed carriage horse, 5 ft 3 in at the withers. */
export function horse(coat: string, dark: string, level: 0 | 1 = 0) {
  const F = new Figure(level), leather = '#1b1512', brass = '#b08a3c', hoof = '#3a332c';
  const muscle = (a: number, t: number) => 1 + 0.03 * Math.cos(a * 3 + t * 9) * Math.sin(t * Math.PI);
  const body = F.tube([[0, 4.35, -2.78, 0.22, 0.3], [0, 4.36, -2.55, 0.62, 0.72], [0, 4.3, -1.95, 0.84, 0.98], [0, 4.08, -0.9, 0.86, 0.98], [0, 3.98, 0.2, 0.9, 1.03], [0, 4.06, 1.2, 0.8, 1.08], [0, 4.22, 1.95, 0.64, 0.98], [0, 4.3, 2.45, 0.42, 0.66], [0, 4.3, 2.7, 0.16, 0.26]] as R5[], 26, 24, { ref: UP, color: coat, mod: muscle });
  const neck = F.tube([[0, 4.5, 1.45, 0.4, 0.95], [0, 5.1, 2.2, 0.34, 0.8], [0, 5.85, 2.92, 0.24, 0.56], [0, 6.5, 3.4, 0.2, 0.4], [0, 6.78, 3.6, 0.17, 0.3]] as R5[], 18, 14, { ref: [0, 0.75, -0.6], color: coat });
  const head = F.tube([[0, 6.86, 3.42, 0.16, 0.16], [0, 6.78, 3.66, 0.235, 0.33], [0, 6.52, 3.98, 0.25, 0.385], [0, 6.14, 4.36, 0.185, 0.27], [0, 5.8, 4.68, 0.145, 0.2], [0, 5.55, 4.9, 0.155, 0.19], [0, 5.42, 5.0, 0.1, 0.12]] as R5[], 16, 18, { ref: [0, 0.65, 0.75], color: (_u, v) => (v > 0.8 ? dark : coat) });
  // blaze, eyes, nostrils, ears
  F.patch3(head, 3, 10, (u, v) => [(u - 0.5) * 0.7, 0.24 + v * 0.55], 0.006, { color: '#d8d0c0' });
  for (const s of [-1, 1]) {
    F.ball(s * 0.225, 6.62, 4.05, 0.035, 0.055, 0.06, 8, 6, { color: '#0d0a08' });
    F.ball(s * 0.1, 5.6, 4.98, 0.03, 0.05, 0.035, 6, 4, { color: '#0d0a08' });
    F.tube([[s * 0.13, 6.9, 3.5, 0.075, 0.05], [s * 0.15, 7.08, 3.52, 0.08, 0.035], [s * 0.15, 7.32, 3.56, 0.012, 0.01]], 8, 6, { color: coat });
    // forelegs, then hind legs with their hocks
    const x = s * 0.44, y = s * 0.46;
    F.tube([[x, 4.15, 1.85, 0.3, 0.46], [x, 3.3, 1.9, 0.235, 0.32], [x, 2.55, 1.9, 0.165, 0.2], [x, 2.05, 1.94, 0.15, 0.175], [x, 1.75, 1.91, 0.105, 0.125], [x, 1.1, 1.88, 0.09, 0.115], [x, 0.72, 1.89, 0.115, 0.14], [x, 0.45, 1.98, 0.09, 0.1], [x, 0.3, 2.04, 0.14, 0.16]], 12, 22, { color: (_u, v) => (v > 0.55 ? dark : coat) });
    F.tube([[y, 4.35, -1.95, 0.34, 0.72], [y, 3.55, -1.72, 0.3, 0.58], [y, 2.85, -2.02, 0.19, 0.32], [y, 2.3, -2.42, 0.13, 0.2], [y, 2.0, -2.56, 0.125, 0.19], [y, 1.65, -2.5, 0.105, 0.14], [y, 1.05, -2.42, 0.092, 0.115], [y, 0.72, -2.4, 0.115, 0.14], [y, 0.45, -2.3, 0.09, 0.1], [y, 0.3, -2.25, 0.14, 0.16]], 12, 24, { color: (_u, v) => (v > 0.55 ? dark : coat) });
    for (const [hx, hz] of [[x, 2.05], [y, -2.24]]) F.tube([[hx, 0.32, hz, 0.145, 0.165], [hx, 0, hz + 0.05, 0.19, 0.215]], 12, 2, { color: hoof });
    // blinkers, traces, breeching
    F.tube([[s * 0.28, 6.74, 3.88, 0.02, 0.05], [s * 0.3, 6.64, 4.02, 0.03, 0.15], [s * 0.28, 6.52, 4.16, 0.02, 0.09]], 6, 4, { ref: UP, color: leather });
    F.tube([[s * 0.72, 4.2, 1.85, 0.03, 0.06], [s * 0.94, 3.95, 0.3, 0.03, 0.06], [s * 0.93, 3.85, -1.5, 0.03, 0.06], [s * 0.95, 3.55, -3.6, 0.03, 0.06]], 5, 14, { ref: UP, color: leather });
    // the reins, back to the box
    F.tube([[s * 0.2, 5.85, 4.55, 0.018, 0.03], [s * 0.4, 5.6, 2.6, 0.018, 0.03], [s * 0.42, 5.3, 0.4, 0.018, 0.03], [s * 0.2, 6.6, -4.6, 0.018, 0.03]], 4, 16, { ref: UP, color: leather });
  }
  const band = (L: Loft, t0: number, t1: number, off: number, color: string, a0 = 0, a1 = 1) => F.patch3(L, 22, 1, (u, v) => [(a0 + (a1 - a0) * u) * Math.PI * 2, t0 + (t1 - t0) * v], off, { color });
  band(body, 0.545, 0.585, 0.03, leather); band(body, 0.55, 0.58, 0.075, leather, -0.14, 0.14); band(body, 0.16, 0.18, 0.025, leather, -0.36, 0.36); band(body, 0.2, 0.56, 0.02, leather, -0.012, 0.012);
  band(head, 0.2, 0.225, 0.012, leather); band(head, 0.62, 0.645, 0.012, leather); band(neck, 0.985, 1, 0.02, leather);
  // the collar, with brass hames
  for (const [r, w, c] of [[0, 0.13, leather], [0.1, 0.05, brass]] as const) F.surf(F.seg(26), F.seg(8, 4), (u, v) => {
    const a = -u * Math.PI * 2, b = v * Math.PI * 2, p = neck.at(a, 0.13, 0.05 + r + w * Math.cos(b)), q = neck.at(a, 0.2, 0.05 + r + w * Math.cos(b));
    return p.lerp(q, 0.5 + Math.sin(b) * w * 3.2);
  }, { closed: true, color: c, from: neck.middle(0.16) });
  // mane along the crest, falling to the off side, and the tail
  F.surf(F.seg(14, 4), F.seg(5, 2), (u, v) => {
    const t = 0.2 + u * 0.78, p = neck.at(0.12 * v + v * 1.35 * (0.8 + 0.2 * Math.sin(u * 40)), t, 0.045 + 0.03 * Math.sin(v * Math.PI) + 0.012 * Math.sin(u * 90));
    return p;
  }, { color: dark, from: neck.middle(0.5) });
  F.tube([[0, 6.95, 3.55, 0.12, 0.08], [0.02, 6.8, 3.85, 0.1, 0.05], [0.02, 6.6, 4.02, 0.03, 0.02]], 8, 5, { ref: [0, 0.6, 0.8], color: dark });
  F.tube([[0, 4.78, -2.6, 0.11, 0.1], [0, 4.62, -2.95, 0.12, 0.12], [0, 3.9, -3.15, 0.17, 0.17], [0, 2.8, -3.12, 0.21, 0.2], [0, 1.9, -3.02, 0.14, 0.12], [0, 1.45, -2.98, 0.02, 0.02]], 12, 14, { color: dark, mod: (a, t) => 1 + 0.14 * t * Math.cos(a * 7 + t * 6) });
  return dress(F.build(), {});
}

/** A California sea lion hauled out: head up, or stretched on the rock. */
export function seaLion(up: boolean, coat: string, belly: string) {
  const F = new Figure(1), y = up ? 1 : 0;
  const c = (u: number) => (Math.cos(u * Math.PI * 2) < -0.35 ? belly : coat);
  F.tube([[0, 0.22, -3.5, 0.16, 0.1], [0, 0.4, -2.9, 0.4, 0.3], [0, 0.72, -1.6, 0.82, 0.66], [0, 0.98, -0.2, 1.08, 0.95], [0, 1.06 + y * 0.2, 1.0, 1.02, 1.02], [0, 1.02 + y * 0.9, 1.9, 0.72, 0.8], [0, 0.98 + y * 1.9, 2.5 + (1 - y) * 0.4, 0.46, 0.48], [0, 0.95 + y * 2.6, 2.85 + (1 - y) * 0.7, 0.4, 0.4], [0, 0.88 + y * 2.75, 3.35 + (1 - y) * 0.7, 0.24, 0.23], [0, 0.86 + y * 2.78, 3.62 + (1 - y) * 0.7, 0.08, 0.08]] as R5[], 30, 44, { ref: UP, color: (u) => c(u) });
  for (const s of [-1, 1]) {
    F.tube([[s * 0.72, 0.85, 1.15, 0.36, 0.16], [s * 1.25, 0.4, 0.95, 0.4, 0.1], [s * 1.9, 0.1, 0.45, 0.32, 0.06], [s * 2.35, 0.05, -0.05, 0.1, 0.03]], 14, 12, { ref: UP, color: '#2a211b' });
    F.tube([[s * 0.12, 0.25, -3.2, 0.14, 0.1], [s * 0.4, 0.12, -3.9, 0.24, 0.06], [s * 0.62, 0.08, -4.5, 0.2, 0.04], [s * 0.7, 0.07, -4.8, 0.04, 0.02]], 12, 8, { ref: UP, color: '#2a211b' });
    F.ball(s * 0.3, 1.1 + y * 2.68, 3.02 + (1 - y) * 0.7, 0.045, 0.05, 0.05, 6, 4, { color: '#0c0a09' });
  }
  return dress(F.build(), {});
}

/** A western gull, wings spread, 4 ft 6 in across. */
export function gull() {
  const F = new Figure(1), white = '#f3f2ec', grey = '#6a7078', black = '#1d1f22';
  F.tube([[0, 0.02, -1.25, 0.26, 0.03], [0, 0.03, -0.8, 0.16, 0.08], [0, 0, -0.35, 0.24, 0.2], [0, -0.02, 0.2, 0.27, 0.25], [0, 0.05, 0.62, 0.17, 0.18], [0, 0.12, 0.86, 0.15, 0.15], [0, 0.1, 1.0, 0.08, 0.07]] as R5[], 16, 16, { ref: UP, color: white });
  F.tube([[0, 0.1, 0.98, 0.045, 0.05], [0, 0.07, 1.16, 0.035, 0.035], [0, 0.03, 1.24, 0.01, 0.01]], 8, 3, { ref: UP, color: '#d9a531' });
  const span: [number, number, number, number][] = [[0.1, 0.1, 0.1, 0.36], [0.55, 0.24, 0.2, 0.34], [1.15, 0.4, 0.24, 0.29], [1.7, 0.36, 0.02, 0.22], [2.2, 0.26, -0.3, 0.12], [2.55, 0.2, -0.58, 0.02]];
  for (const s of [-1, 1]) F.tube(span.map(([x, y, z, c]) => [s * x, y, z, c, 0.025]), 10, 16, { ref: UP, color: (_u, v) => (v > 0.84 ? black : v > 0.02 ? grey : white) });
  return dress(F.build(), {});
}
