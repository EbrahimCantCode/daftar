import { describe, expect, it } from 'vitest';
import { buildCycleContext, cycleFor } from './cycles';
import { goalStreak, spendOnDay } from './goal';
import { cumulativeSpend, dailySpend, dailyStats, descriptionTrend, records, topDescriptions } from './insights';
import { buildMonthReport } from './report';
import { slicesOf } from './slices';
import { groupLabel, isSpending } from './spending';
import { breakdown, totalsOf } from './totals';
import type { Entry, EntryType } from './types';
import { buildYearReport } from './yearReport';

let seq = 0;
const e = (date: string, amountFils: number, description: string, type: EntryType, extra: Partial<Entry> = {}): Entry => ({
  id: `e${++seq}`,
  date,
  amountFils,
  description,
  type,
  createdAt: seq,
  ...extra,
});

const entries = [
  e('2026-11-26', 150_000, 'Salary', 'income', { salary: true }),
  e('2026-12-01', 4_000, 'Dinner', 'spend'),
  e('2026-12-02', 20_000, 'Dinner', 'lent', { id: 'l1', person: 'Ali' }),
  e('2026-12-03', 5_000, 'Loan', 'lent', { id: 'l2', person: ' ali' }),
  e('2026-12-05', 8_000, 'Dinner', 'repaid', { person: 'Ali', loanId: 'l1' }),
];
const today = '2026-12-06';
const ctx = buildCycleContext(entries, 26);
const cycle = cycleFor(today, ctx);
const SPENT = 29_000;

describe('spending', () => {
  it('is spend and lent entries, and nothing else', () => {
    expect(entries.filter(isSpending).map((x) => x.type)).toEqual(['spend', 'lent', 'lent']);
  });

  it('groups loans by person, apart from spending with the same description', () => {
    expect(groupLabel(entries[2]!)).toBe('Lent to Ali');
    const groups = breakdown(entries.filter(isSpending)).map((r) => [r.key, r.totalFils, r.type]);
    expect(groups).toEqual([
      ['lent to ali', 25_000, 'lent'],
      ['dinner', 4_000, 'spend'],
    ]);
  });

  it('adds up to the same amount everywhere', () => {
    const sum = (list: { totalFils: number }[]) => list.reduce((s, x) => s + x.totalFils, 0);
    expect(totalsOf(entries).spentFils).toBe(SPENT);
    expect(sum(slicesOf(entries, 'spend'))).toBe(SPENT);
    expect(cumulativeSpend(entries, cycle).at(-1)).toBe(SPENT);
    expect(dailySpend(entries, cycle).reduce((s, d) => s + d.fils, 0)).toBe(SPENT);
    const stats = dailyStats(entries, [cycle], today);
    expect(stats.averageFils).toBe(Math.round(SPENT / stats.days));
  });

  it('keeps the entries behind each slice', () => {
    expect(slicesOf(entries, 'spend').map((s) => s.entries.length)).toEqual([2, 1]);
  });

  it('counts toward the daily goal and streak', () => {
    expect(spendOnDay(entries, '2026-12-02')).toBe(20_000);
    expect(spendOnDay(entries, '2026-12-05')).toBe(0);
    expect(goalStreak(entries, 5_000, '2026-12-01', today)).toMatchObject({ current: 3, best: 3 });
  });

  it('shows in trends and records', () => {
    expect(topDescriptions(entries, [cycle]).map((d) => d.key)).toEqual(['lent to ali', 'dinner']);
    expect(descriptionTrend(entries, [cycle], 'lent to ali')).toEqual([25_000]);
    expect(records(entries, ctx, today).biggestExpense?.id).toBe('l1');
  });

  it('shows in both reports', () => {
    const base = { entries, recurring: [], paydayDay: 26, today, includeEntries: false };
    for (const md of [buildMonthReport({ ...base, cycleKey: cycle.key }), buildYearReport({ ...base, year: '2026' })]) {
      expect(md).toMatch(/\| Spent \| 29\.000/);
      expect(md).toMatch(/\| Total out \| 29\.000/);
      expect(md).toMatch(/\| Paid back \| 8\.000/);
      expect(md).toMatch(/\| Left \| 129\.000/);
      expect(md).toMatch(/\| Lent to Ali \| 2 \| 25\.000/i);
      expect(md).toContain('Money lent counts as spent');
    }
  });
});
