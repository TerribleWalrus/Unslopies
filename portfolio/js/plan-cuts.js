// KhmerDub's episode planner (app/src/plan/plan.ts), unchanged apart from the types.
// Seconds in, cuts out. It never cuts inside speech.
const IDEAL_LENGTH = 15 * 60;

export function planCuts(durationSec, silences, { minMin, maxMin, minRestMin, maxMergedMin }) {
  const min = minMin * 60, max = maxMin * 60, minRest = minRestMin * 60, cuts = [];
  let start = 0;
  while (durationSec - start > max) {
    const inWindow = silences.map((s) => ({ s, c: (s.start + s.end) / 2 }))
      .filter(({ c }) => c - start >= min && c - start <= max);
    let candidates = inWindow.filter(({ c }) => durationSec - c >= minRest);
    if (!candidates.length) candidates = inWindow;
    if (!candidates.length) throw new Error('no silence in this window');
    const best = candidates.reduce((a, b) => {
      if (b.s.duration !== a.s.duration) return b.s.duration > a.s.duration ? b : a;
      return Math.abs(b.c - start - IDEAL_LENGTH) < Math.abs(a.c - start - IDEAL_LENGTH) ? b : a;
    });
    cuts.push({ start, end: best.c, silence: best.s });
    start = best.c;
  }
  const prev = cuts.at(-1);
  if (prev && durationSec - start < minRest) {
    if (durationSec - prev.start > maxMergedMin * 60) throw new Error('the last episode is too short');
    prev.end = durationSec;
    delete prev.silence;
  } else cuts.push({ start, end: durationSec });
  return cuts;
}
