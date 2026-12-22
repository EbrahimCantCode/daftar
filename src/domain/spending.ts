import type { Entry } from './types';

// The one definition of "spent". Money lent to someone counts as spent on the day it's
// lent; being paid back never undoes that, it adds to what's left instead (see leftOf).

export const isSpending = (e: Entry): boolean => e.type === 'spend' || e.type === 'lent';

/** What an entry is grouped under in breakdowns: its description, or the person for a loan. */
export const groupLabel = (e: Entry): string => (e.type === 'lent' ? `Lent to ${e.person ?? 'someone'}` : e.description);
