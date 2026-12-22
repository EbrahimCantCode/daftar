import { describe, expect, it } from 'vitest';
import { loanImportErrors, parseImport, toCsv } from './csv';
import { DEFAULT_SETTINGS, type Entry } from './types';

const loan: Entry = { id: 'l', date: '2026-12-01', amountFils: 20_000, description: 'Car', type: 'lent', person: 'Ali', createdAt: 1 };
const paid = (id: string, amountFils: number): Entry => ({ ...loan, id, date: '2026-12-05', amountFils, type: 'repaid', loanId: 'l', createdAt: 2 });
const file = (...entries: Entry[]) => parseImport(toCsv({ entries, recurring: [], settings: DEFAULT_SETTINGS }));

describe('loanImportErrors', () => {
  it('accepts a full backup either way, also over itself', () => {
    const f = file(loan, paid('a', 8_000), paid('b', 12_000));
    expect(f.errors).toEqual([]);
    expect(loanImportErrors(f, [], 'replace')).toEqual([]);
    expect(loanImportErrors(f, [loan, paid('a', 8_000), paid('b', 12_000)], 'merge')).toEqual([]);
  });

  it('refuses a repayment without its loan, unless the loan is already in the ledger', () => {
    const f = file(paid('a', 8_000));
    expect(loanImportErrors(f, [], 'merge')).toEqual([{ line: 3, message: 'Ali paid back 8.000 BD on 2026-12-05, but the loan is missing.' }]);
    expect(loanImportErrors(f, [loan], 'merge')).toEqual([]);
    expect(loanImportErrors(f, [loan], 'replace')).toHaveLength(1);
  });

  it('refuses more paid back than was lent, counting repayments already in the ledger', () => {
    expect(loanImportErrors(file(loan, paid('a', 25_000)), [], 'replace')[0]!.message).toBe('Ali would have paid back 25.000 BD of a 20.000 BD loan.');
    const f = file(loan, paid('b', 15_000));
    expect(loanImportErrors(f, [], 'merge')).toEqual([]);
    expect(loanImportErrors(f, [loan, paid('a', 8_000)], 'merge')).toHaveLength(1);
  });

  it('refuses an old file that would turn a repaid loan back into spending', () => {
    const old = file({ ...loan, type: 'spend', person: undefined });
    expect(loanImportErrors(old, [loan, paid('a', 8_000)], 'merge')).toHaveLength(1);
    expect(loanImportErrors(old, [loan], 'merge')).toEqual([]);
  });

  it('leaves problems the file has nothing to do with alone', () => {
    const other: Entry = { ...loan, id: 'x', type: 'spend', person: undefined };
    expect(loanImportErrors(file(other), [paid('a', 8_000)], 'merge')).toEqual([]);
  });
});
