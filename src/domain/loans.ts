import { byDateThenCreated } from './markdown';
import { cleanDescription, descriptionKey } from './text';
import type { Entry } from './types';

// Money lent to people. A loan is a "lent" entry with the person's name; each
// repayment is a "repaid" entry pointing back at it. Everything else (what's still
// owed, who owes the most) is worked out from those entries, so the ledger, the
// totals and the loans page can never disagree.

/** The "what for" given to a loan when none is typed. */
export const DEFAULT_LOAN_REASON = 'Loan';

export interface Loan {
  entry: Entry;
  /** Oldest first. */
  repayments: Entry[];
  repaidFils: number;
  /** Still owed; 0 once settled. */
  outstandingFils: number;
}

export interface Person {
  key: string;
  name: string;
  outstandingFils: number;
  /** Open loans, oldest first. */
  loans: Loan[];
}

export const isLoanEntry = (e: Entry): boolean => e.type === 'lent' || e.type === 'repaid';

/** Every loan with its repayments, oldest first. */
export function loansOf(entries: readonly Entry[]): Loan[] {
  const byLoan = new Map<string, Entry[]>();
  for (const e of entries) {
    if (e.type !== 'repaid' || !e.loanId) continue;
    const list = byLoan.get(e.loanId);
    if (list) list.push(e);
    else byLoan.set(e.loanId, [e]);
  }
  return entries
    .filter((e) => e.type === 'lent')
    .sort(byDateThenCreated)
    .map((entry) => {
      const repayments = (byLoan.get(entry.id) ?? []).sort(byDateThenCreated);
      const repaidFils = repayments.reduce((s, r) => s + r.amountFils, 0);
      return { entry, repayments, repaidFils, outstandingFils: Math.max(0, entry.amountFils - repaidFils) };
    });
}

export function totalOwed(loans: readonly Loan[]): number {
  return loans.reduce((s, l) => s + l.outstandingFils, 0);
}

/** People with open loans, biggest debt first. "Ali" and " ali" are the same person. */
export function peopleOwing(loans: readonly Loan[]): Person[] {
  const people = new Map<string, Person>();
  for (const loan of loans) {
    if (loan.outstandingFils === 0) continue;
    const name = cleanDescription(loan.entry.person ?? '');
    const key = descriptionKey(name);
    const p = people.get(key) ?? { key, name, outstandingFils: 0, loans: [] };
    p.name = name; // the latest spelling wins
    p.outstandingFils += loan.outstandingFils;
    p.loans.push(loan);
    people.set(key, p);
  }
  return [...people.values()].sort((a, b) => b.outstandingFils - a.outstandingFils || a.name.localeCompare(b.name));
}

/** Everyone ever lent to, most recent first, for name suggestions. */
export function peopleNames(loans: readonly Loan[]): string[] {
  const names = new Map<string, string>();
  for (const l of [...loans].sort((a, b) => b.entry.createdAt - a.entry.createdAt)) {
    const name = cleanDescription(l.entry.person ?? '');
    const key = descriptionKey(name);
    if (key && !names.has(key)) names.set(key, name);
  }
  return [...names.values()];
}

/** The most a repayment can be: what's owed, plus the repayment's own amount while editing it. */
export function maxRepayment(loan: Loan, editing?: Entry): number {
  const others = loan.repayments.filter((r) => r.id !== editing?.id).reduce((s, r) => s + r.amountFils, 0);
  return Math.max(0, loan.entry.amountFils - others);
}

/** How an entry reads in the ledger and reports: "Lent to Ali: Dinner", "Ali paid back: Dinner". */
export function entryLabel(e: Entry): string {
  if (!isLoanEntry(e)) return e.description;
  const who = e.person ?? 'someone';
  const what = e.description === DEFAULT_LOAN_REASON ? '' : `: ${e.description}`;
  return e.type === 'lent' ? `Lent to ${who}${what}` : `${who} paid back${what}`;
}
