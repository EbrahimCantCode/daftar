import { describe, expect, it } from 'vitest';
import { entryLabel, loansOf, maxRepayment, peopleNames, peopleOwing, totalOwed } from './loans';
import { loansSection } from './report';
import { leftOf, outgoing, totalsOf } from './totals';
import type { Entry } from './types';

let seq = 0;
const lent = (id: string, person: string, date: string, amountFils: number, description = 'Loan'): Entry => ({
  id,
  date,
  amountFils,
  description,
  type: 'lent',
  person,
  createdAt: ++seq,
});
const repaid = (loanId: string, person: string, date: string, amountFils: number): Entry => ({
  id: `r${++seq}`,
  date,
  amountFils,
  description: 'Loan',
  type: 'repaid',
  person,
  loanId,
  createdAt: seq,
});
const salary = (date: string, amountFils: number): Entry => ({ id: `s${++seq}`, date, amountFils, description: 'Salary', type: 'income', salary: true, createdAt: seq });

const entries = [
  lent('a', 'Ali', '2026-11-28', 20_000, 'Dinner'),
  lent('b', 'Sara', '2026-12-01', 50_000),
  lent('c', ' ali ', '2026-12-03', 5_500),
  repaid('a', 'Ali', '2026-12-05', 8_000),
  repaid('b', 'Sara', '2026-12-10', 50_000),
];

describe('loansOf', () => {
  it('works out what is still owed after part payments', () => {
    const loans = loansOf(entries);
    expect(loans.map((l) => [l.entry.id, l.repaidFils, l.outstandingFils])).toEqual([
      ['a', 8_000, 12_000],
      ['b', 50_000, 0],
      ['c', 0, 5_500],
    ]);
    expect(totalOwed(loans)).toBe(17_500);
  });

  it('never owes less than nothing, and ignores repayments of a missing loan', () => {
    expect(loansOf([lent('x', 'Ali', '2026-12-01', 1_000), repaid('x', 'Ali', '2026-12-02', 5_000)])[0]!.outstandingFils).toBe(0);
    expect(loansOf([repaid('gone', 'Ali', '2026-12-02', 5_000)])).toEqual([]);
  });
});

describe('people', () => {
  it('groups open loans by name, whatever the spelling, and leaves out settled people', () => {
    const people = peopleOwing(loansOf(entries));
    expect(people.map((p) => [p.name, p.outstandingFils, p.loans.length])).toEqual([['ali', 17_500, 2]]);
  });

  it('suggests each name once, most recent first', () => {
    expect(peopleNames(loansOf(entries))).toEqual(['ali', 'Sara']);
  });
});

describe('maxRepayment', () => {
  it('is what is owed, plus the repayment being edited', () => {
    const loan = loansOf(entries)[0]!;
    expect(maxRepayment(loan)).toBe(12_000);
    expect(maxRepayment(loan, loan.repayments[0])).toBe(20_000);
  });
});

describe('loans and the money left', () => {
  it('takes a loan out of Left, and puts each repayment back', () => {
    const before = [salary('2026-11-26', 150_000)];
    const loan = lent('l', 'Ali', '2026-11-28', 20_000);
    expect(leftOf(totalsOf(before))).toBe(150_000);
    expect(leftOf(totalsOf([...before, loan]))).toBe(130_000);
    expect(leftOf(totalsOf([...before, loan, repaid('l', 'Ali', '2026-12-05', 8_000)]))).toBe(138_000);
    expect(leftOf(totalsOf([...before, loan, repaid('l', 'Ali', '2026-12-05', 20_000)]))).toBe(150_000);
  });

  it('adds a repayment to the cycle it arrives in', () => {
    // Lent last cycle, so this cycle only sees the money coming back.
    expect(leftOf(totalsOf([salary('2026-12-26', 150_000), repaid('l', 'Ali', '2026-12-28', 20_000)]))).toBe(170_000);
  });

  it('counts lending as spent, and paying back as neither income nor less spent', () => {
    const t = totalsOf(entries);
    expect(t).toMatchObject({ spentFils: 75_500, totalOutFils: 75_500, incomeFils: 0, netSavedFils: 0, repaidFils: 58_000 });
    expect(outgoing(entries).map((e) => e.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('loansSection', () => {
  it('lists what moved and what was still owed on the day', () => {
    const upTo = '2026-12-04';
    const md = loansSection(entries, entries.filter((e) => e.date <= upTo), upTo, 'cycle')!;
    expect(md).toContain('| 2026-11-28 | Ali | Dinner | lent |');
    expect(md).toContain('Still owed on 2026-12-04: 75.500');
    expect(md).not.toContain('| paid back |');
  });

  it('still shows open loans when nothing moved, and is left out without loans', () => {
    expect(loansSection(entries, [], '2026-12-31', 'cycle')).toContain('- Ali: 12.000 BD of 20.000 BD (Dinner, lent 2026-11-28)');
    expect(loansSection([], [], '2026-12-31', 'cycle')).toBeNull();
  });
});

describe('entryLabel', () => {
  it('names the person, and what it was for when given', () => {
    expect(entryLabel(entries[0]!)).toBe('Lent to Ali: Dinner');
    expect(entryLabel(entries[1]!)).toBe('Lent to Sara');
    expect(entryLabel(entries[3]!)).toBe('Ali paid back');
    expect(entryLabel(salary('2026-12-26', 1))).toBe('Salary');
  });
});
