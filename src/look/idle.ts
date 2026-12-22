// Work that can wait until after the first frame: procedural textures,
// coarse LOD copies, anything that would otherwise lengthen the load. Queue a
// generator; it runs a step at a time in the browser's idle periods, so the
// walk stays smooth while it finishes.
//
//   later(function* () { for (const m of meshes) { makeLod(m); yield; } });
//
// Test renders (?static) call flushIdle() so every picture is complete.

type Job = Iterator<unknown>;
const jobs: Job[] = [];
let scheduled = false;

const ric: (cb: (d: { timeRemaining(): number }) => void) => void =
  typeof requestIdleCallback === 'function'
    ? (cb) => requestIdleCallback(cb, { timeout: 200 })
    : (cb) => setTimeout(() => { const t = performance.now() + 8; cb({ timeRemaining: () => t - performance.now() }); }, 16);

function pump(deadline: { timeRemaining(): number }) {
  scheduled = false;
  const start = performance.now();
  while (jobs.length && (deadline.timeRemaining() > 2 || performance.now() - start < 4)) {
    if (jobs[0].next().done) jobs.shift();
  }
  if (jobs.length) schedule();
}

function schedule() {
  if (scheduled) return;
  scheduled = true;
  ric(pump);
}

/** Run a job in idle time, one `yield` at a time. */
export function later(job: () => Generator<unknown, void, unknown>) {
  jobs.push(job());
  schedule();
}

/**
 * Give queued jobs a slice of this frame (called from the render loop). Idle
 * callbacks alone come only every 200 ms while the scene animates, which left
 * jobs half done for many seconds.
 */
export function idleTick(ms = 3) {
  const end = performance.now() + ms;
  while (jobs.length && performance.now() < end) if (jobs[0].next().done) jobs.shift();
}

/** Run every queued job to the end now. */
export function flushIdle() {
  while (jobs.length) if (jobs[0].next().done) jobs.shift();
}

export function idleBusy() {
  return jobs.length > 0;
}
