/** Pure rate maths for Clothsy's documented limits (Part 17.6). */
export const START_LIMIT = 12; // per rolling 60 s per account (docs)
export const START_CAP = 11; // we keep a margin of one
export const POLL_BUDGET_PER_MIN = 50; // well under 600/min/account and 30/min/try-on
export const MIN_POLL_GAP_MS = 2500;
export const STUCK_STARTING_MS = 30_000;

export const startSlots = (startedInLast60s: number) => Math.max(0, START_CAP - startedInLast60s);

export const nextPollMs = (pendingCount: number) =>
  Math.max(MIN_POLL_GAP_MS, Math.ceil((Math.max(1, pendingCount) * 60_000) / POLL_BUDGET_PER_MIN));

export const shouldPoll = (lastPolledAt: number | null, now: number) => lastPolledAt == null || now - lastPolledAt >= MIN_POLL_GAP_MS;

/** Simulate the start window: given request times, when does each start? (used by tests and docs) */
export function simulateStarts(requestTimes: number[], tickMs = 1000, horizonMs = 600_000) {
  const queue = [...requestTimes].sort((a, b) => a - b);
  const started: number[] = [];
  for (let t = 0; t <= horizonMs && queue.length; t += tickMs) {
    const recent = started.filter((s) => t - s < 60_000).length;
    let slots = startSlots(recent);
    while (slots > 0 && queue.length && queue[0] <= t) {
      queue.shift();
      started.push(t);
      slots--;
    }
  }
  return started;
}
