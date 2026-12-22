import { describe, expect, it } from 'vitest';
import { buildCycleContext, cycleByKey, entriesInCycle } from './cycles';
import { loansOf, peopleOwing, totalOwed } from './loans';
import { buildMonthReport } from './report';
import { leftOf, totalsOf } from './totals';
import type { Entry } from './types';
import { buildYearReport } from './yearReport';

// One loan followed over three pay cycles and a new year: lent in December, untouched
// in January, part paid in February.
let seq = 0;
const e = (date: string, amountFils: number, description: string, type: Entry['type'], extra: Partial<Entry> = {}): Entry => ({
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
  e('2026-12-10', 20_000, 'Car', 'lent', { id: 'l', person: 'Ali' }),
  e('2026-12-26', 150_000, 'Salary', 'income', { salary: true }),
  e('2027-01-26', 150_000, 'Salary', 'income', { salary: true }),
  e('2027-02-03', 8_000, 'Car', 'repaid', { person: 'Ali', loanId: 'l' }),
];
const asOf = (today: string) => entries.filter((x) => x.date <= today);
const month = (cycleKey: string, today: string) =>
  buildMonthReport({ entries: asOf(today), recurring: [], paydayDay: 26, cycleKey, today, includeEntries: true });

describe('a loan across cycles', () => {
  it('stays owed until it is paid back, whatever cycle it is', () => {
    const owed = (today: string) => totalOwed(loansOf(asOf(today)));
    expect(['2026-12-20', '2026-12-26', '2027-01-20', '2027-01-26', '2027-02-10'].map(owed)).toEqual([20_000, 20_000, 20_000, 20_000, 12_000]);
    expect(peopleOwing(loansOf(entries))[0]).toMatchObject({ name: 'Ali', outstandingFils: 12_000 });
  });

  it('is spent once, in the cycle it was lent, and comes back in the cycle it is repaid', () => {
    const ctx = buildCycleContext(entries, 26);
    const totals = ['2026-12', '2027-01', '2027-02'].map((k) => totalsOf(entriesInCycle(entries, cycleByKey(k, ctx))));
    expect(totals.map((t) => t.spentFils)).toEqual([20_000, 0, 0]);
    expect(totals.map(leftOf)).toEqual([130_000, 150_000, 158_000]);
  });

  it('is reported as a loan in every cycle while it is open', () => {
    const dec = month('2026-12', '2026-12-20');
    const jan = month('2027-01', '2027-01-20');
    const feb = month('2027-02', '2027-02-10');
    for (const md of [dec, jan, feb]) expect(md).toContain('## Loans to people');
    expect(feb).not.toContain('from savings − total out');
    expect(dec).toContain('- Ali: 20.000 BD of 20.000 BD (Car, lent 2026-12-10)');
    expect(jan).toContain('Nothing lent or paid back this cycle.');
    expect(jan).toContain('- Ali: 20.000 BD of 20.000 BD (Car, lent 2026-12-10)');
    expect(feb).toContain('- Ali: 12.000 BD of 20.000 BD (Car, lent 2026-12-10)');
    const year = buildYearReport({ entries, recurring: [], paydayDay: 26, year: '2027', today: '2027-02-10', includeEntries: true });
    expect(year).toContain('| Total out | Paid back | Savings rate |');
    expect(year).toMatch(/\| February \|.*\| 8\.000 BD \| 0% \|/);
    expect(year).toContain('- Ali: 12.000 BD of 20.000 BD (Car, lent 2026-12-10)');
  });
});
