import { DEFAULT_LOAN_REASON, peopleOwing, totalOwed, type Loan } from '../../../domain/loans';
import { shortDate } from '../../../domain/markdown';
import { formatFils } from '../../../domain/money';
import { href } from '../../../state/router';
import { loans } from '../../../state/store';
import { Amount } from '../../components/Amount';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { EntryRow } from '../../components/EntryRow';
import { IconButton } from '../../components/IconButton';
import { StatCard, StatGrid } from '../../components/StatCard';
import { TopBar } from '../../components/TopBar';
import { LoanSheet, openLoan } from './LoanSheet';
import { RepaymentSheet, openRepayment } from './RepaymentSheet';

const reasonOf = (l: Loan) => (l.entry.description === DEFAULT_LOAN_REASON ? '' : l.entry.description);

/** Who owes you money, how much, and what's been paid back. */
export function LoansPage() {
  const all = loans.value;
  const people = peopleOwing(all);
  const settled = all.filter((l) => l.outstandingFils === 0).reverse();

  return (
    <div class="screen">
      <TopBar title="Loans" back={href('more')} />
      {all.length === 0 ? (
        <EmptyState title="Nobody owes you anything.">
          <p>When you lend someone money, write it here.</p>
        </EmptyState>
      ) : (
        <StatGrid label="What you’re owed">
          <StatCard label="Owed to you" value={<Amount fils={totalOwed(all)} />} />
          <StatCard label="People" value={people.length} sub={people.length === 0 ? 'all settled' : people.length === 1 ? 'still owes you' : 'still owe you'} />
        </StatGrid>
      )}

      <div class="section">
        <Button icon="plus" onClick={() => openLoan()}>
          New loan
        </Button>
      </div>

      {people.map((p, i) => (
        <section class="section" key={p.key} aria-labelledby={`person-${i}`}>
          <h2 class="loan-person" id={`person-${i}`}>
            <span>{p.name}</span>
            <Amount fils={p.outstandingFils} />
          </h2>
          <ul>
            {p.loans.map((l) => (
              <li class="loan-row" key={l.entry.id}>
                <EntryRow
                  type="lent"
                  amountFils={l.outstandingFils}
                  onClick={() => openLoan(l.entry)}
                  srText={l.repaidFils > 0 ? `, still owed of ${formatFils(l.entry.amountFils)}` : ', still owed'}
                  leading={<span class="loan-date">{shortDate(l.entry.date)}</span>}
                >
                  {reasonOf(l) || (l.repaidFils > 0 ? `of ${formatFils(l.entry.amountFils, { unit: false })}` : 'Loan')}
                </EntryRow>
                <IconButton icon="check" label={`${p.name} paid back ${reasonOf(l) || 'the loan'}`} onClick={() => openRepayment(l)} />
              </li>
            ))}
          </ul>
        </section>
      ))}

      {settled.length > 0 && (
        <section class="section" aria-labelledby="loans-settled">
          <h2 class="section-title" id="loans-settled">
            Paid back
          </h2>
          <ul>
            {settled.map((l) => (
              <li key={l.entry.id}>
                <EntryRow
                  type="lent"
                  muted
                  amountFils={l.entry.amountFils}
                  onClick={() => openLoan(l.entry)}
                  leading={<span class="loan-date">{shortDate(l.entry.date)}</span>}
                >
                  {l.entry.person}
                  {reasonOf(l) && `: ${reasonOf(l)}`}
                </EntryRow>
              </li>
            ))}
          </ul>
        </section>
      )}

      <LoanSheet />
      <RepaymentSheet />
    </div>
  );
}
