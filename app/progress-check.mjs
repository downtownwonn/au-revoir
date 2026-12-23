// node app/progress-check.mjs - the unlock date formula (app/progress.js) at score 0, medium and max for 3 / 6 / 9 months.
import { dueAt, scoreFor, baseOffset, SHIFT, PHASES } from './progress.js';
const DAY = 864e5, startedAt = new Date(2026, 11, 15).getTime();
const day = (t) => ((t - startedAt) / DAY).toFixed(1);
let ok = true;
for (const months of [3, 6, 9]) {
  const setup = { months, startedAt };
  // score 0 = nothing; medium = half of what each phase expects by its base date; max = everything
  console.log(`\n${months} months (start 2026-12-15, base step ${(baseOffset(2, setup) / DAY).toFixed(1)} days)`);
  console.log('phase  base   score0 (+30%)  medium        max (-30%)');
  for (let k = 2; k <= PHASES; k++) {
    const base = baseOffset(k, setup), row = [k, day(startedAt + base)], d = base / DAY;
    const C = { zero: { visits: 0, letters: 0, photos: 0, care: 0 }, medium: { visits: 0.3 * d, letters: 0, photos: 5 * 0.75 * d / 7, care: 1.5 * d },
      max: { visits: 999, letters: 999, photos: 0, care: 9999 } };
    for (const [name, c] of Object.entries(C)) {
      const s = scoreFor(k, setup, c), due = dueAt(k, setup, c), r = (due - startedAt) / base - 1;
      if (r > SHIFT + 1e-9 || r < -SHIFT - 1e-9) ok = false;
      if (name === 'zero' && Math.abs(r - SHIFT) > 1e-9) ok = false;
      if (name === 'max' && Math.abs(r + SHIFT) > 1e-9) ok = false;
      if (name === 'medium' && Math.abs(r) > 1e-9) ok = false;
      row.push(`${day(due)} (${s.toFixed(2)}, ${r >= 0 ? '+' : ''}${(r * 100).toFixed(0)}%)`);
    }
    console.log(row.join('  '));
  }
}
console.log(ok ? '\nOK: every date within ±30 % of its base; score 0 = +30 %, medium (0.5) = base date, max = -30 %' : '\nFAIL');
process.exit(ok ? 0 : 1);
