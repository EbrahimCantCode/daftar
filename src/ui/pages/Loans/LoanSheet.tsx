import { signal } from '@preact/signals';
import { isValidDate } from '../../../domain/dates';
import { DEFAULT_LOAN_REASON, entryLabel, peopleNames, type Loan } from '../../../domain/loans';
import { shortDate } from '../../../domain/markdown';
import { amountError, filsToPlain, formatFils, parseFils } from '../../../domain/money';
import { cleanDescription, descriptionKey } from '../../../domain/text';
import type { Entry } from '../../../domain/types';
import { addEntry, loans, removeLoan, today, updateEntry, updateLoan } from '../../../state/store';
import { BottomSheet } from '../../components/BottomSheet';
import { Button } from '../../components/Button';
import { Chip, Chips } from '../../components/Chips';
import { EntryRow } from '../../components/EntryRow';
import { FormActions, FormRow, Hint } from '../../components/Form';
import { AmountInput, FieldError, TextInput } from '../../components/TextInput';
import { showToast } from '../../components/Toast';
import { openRepayment } from './RepaymentSheet';

const editingId = signal<string | null>(null);
/** An ordinary spend entry being turned into a loan. */
const converting = signal<Entry | null>(null);
const personText = signal('');
const amountText = signal('');
const reasonText = signal('');
const dateText = signal('');
const errors = signal<{ person?: string; amount?: string; date?: string }>({});
const busy = signal(false);

let dialog: HTMLDialogElement | null = null;
let personInput: HTMLInputElement | null = null;
let amountInput: HTMLInputElement | null = null;

const findLoan = (id: string | null): Loan | undefined => loans.value.find((l) => l.entry.id === id);

/** Opens a blank loan, or an existing one (its "lent" entry) to edit. */
export function openLoan(entry?: Entry) {
  editingId.value = entry?.id ?? null;
  converting.value = null;
  personText.value = entry?.person ?? '';
  amountText.value = entry ? filsToPlain(entry.amountFils) : '';
  reasonText.value = !entry || entry.description === DEFAULT_LOAN_REASON ? '' : entry.description;
  dateText.value = entry?.date ?? today.value;
  errors.value = {};
  if (!dialog || dialog.open) return;
  dialog.showModal();
  // An existing loan is usually opened to look at it, so don't raise the keyboard.
  if (!entry) personInput?.focus();
}

/** Opens a new loan with what was already typed in quick add. `from` is the entry to turn into a loan, if any. */
export function openLoanFrom(typed: { amount: string; reason: string; date: string }, from?: Entry) {
  openLoan();
  converting.value = from ?? null;
  amountText.value = typed.amount;
  reasonText.value = typed.reason;
  dateText.value = typed.date;
}

async function remove(loan: Loan) {
  dialog?.close();
  const undo = await removeLoan(loan);
  showToast(`Crossed out “${entryLabel(loan.entry)}”`, { actionLabel: 'Undo', action: undo });
}

export function LoanSheet({ onSaved }: { onSaved?: (date: string) => void }) {
  const loan = findLoan(editingId.value);
  const err = errors.value;
  const typed = descriptionKey(personText.value);
  const names = peopleNames(loans.value)
    .filter((n) => descriptionKey(n) !== typed && descriptionKey(n).startsWith(typed))
    .slice(0, 8);

  const save = async (e: Event) => {
    e.preventDefault();
    if (busy.value) return;
    const person = cleanDescription(personText.value);
    const amountFils = parseFils(amountText.value);
    const date = dateText.value;
    const firstRepaid = loan?.repayments[0]?.date;
    const errs: typeof errors.value = {};
    if (!person) errs.person = 'Who did you lend it to?';
    if (amountFils === null) errs.amount = amountText.value.trim() ? amountError('20 or 12.500') : 'How much did you lend?';
    else if (loan && amountFils < loan.repaidFils) errs.amount = `They already paid back ${formatFils(loan.repaidFils)}`;
    if (!isValidDate(date)) errs.date = 'Pick a date';
    else if (firstRepaid && date > firstRepaid) errs.date = `They started paying back on ${shortDate(firstRepaid)}`;
    errors.value = errs;
    if (errs.person) return personInput?.focus();
    if (errs.amount) return amountInput?.focus();
    if (errs.date) return;

    busy.value = true;
    try {
      const reason = cleanDescription(reasonText.value);
      // Someone who wrote just the name as the description shouldn't get "Lent to Ali: Ali".
      const description = !reason || descriptionKey(reason) === descriptionKey(person) ? DEFAULT_LOAN_REASON : reason;
      const draft = { person, amountFils: amountFils!, date, description };
      const from = converting.value;
      if (loan) await updateLoan(loan, { ...loan.entry, ...draft });
      else if (from) await updateEntry({ ...from, ...draft, type: 'lent' });
      else await addEntry({ ...draft, type: 'lent' });
      if (from) showToast(`Now a loan to ${person}`, { actionLabel: 'Undo', action: () => updateEntry(from) });
      else showToast(loan ? 'Saved' : `Wrote down ${formatFils(draft.amountFils)} lent to ${person}`);
      dialog?.close();
      onSaved?.(date);
    } catch (error) {
      console.error(error);
      showToast('Could not save. Please try again.');
    } finally {
      busy.value = false;
    }
  };

  return (
    <BottomSheet
      title={loan ? `Lent to ${loan.entry.person}` : converting.value ? 'Make it a loan' : 'New loan'}
      dialogRef={(el) => {
        dialog = el;
      }}
      onClose={() => {
        editingId.value = null;
        converting.value = null;
      }}
    >
      {loan && (
        <section class="loan-status" aria-label="Repayments">
          <p>{loan.outstandingFils > 0 ? `Still owes ${formatFils(loan.outstandingFils)}` : 'Paid back in full'}</p>
          {loan.repayments.map((r) => (
            <EntryRow
              key={r.id}
              type="repaid"
              amountFils={r.amountFils}
              onClick={() => {
                dialog?.close();
                openRepayment(loan, r);
              }}
            >
              Paid back {shortDate(r.date)}
            </EntryRow>
          ))}
          {loan.outstandingFils > 0 && (
            <Button
              icon="plus"
              onClick={() => {
                dialog?.close();
                openRepayment(loan);
              }}
            >
              Add a payment
            </Button>
          )}
        </section>
      )}
      <form onSubmit={save} noValidate>
        <FormRow label="Who" htmlFor="loan-person">
          <TextInput
            inputRef={(el) => {
              personInput = el;
            }}
            id="loan-person"
            autoComplete="off"
            autoCapitalize="sentences"
            enterKeyHint="next"
            placeholder="Their name"
            maxLength={60}
            value={personText.value}
            invalid={!!err.person}
            describedBy={err.person ? 'loan-person-err' : undefined}
            onInput={(v) => (personText.value = v)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                amountInput?.focus();
              }
            }}
          />
          {err.person && <FieldError id="loan-person-err">{err.person}</FieldError>}
          {!loan && names.length > 0 && (
            <Chips label="People you’ve lent to">
              {names.map((n) => (
                <Chip
                  key={n}
                  onClick={() => {
                    personText.value = n;
                    errors.value = { ...errors.value, person: undefined };
                    amountInput?.focus();
                  }}
                >
                  {n}
                </Chip>
              ))}
            </Chips>
          )}
        </FormRow>

        <FormRow label="Amount" htmlFor="loan-amount">
          <AmountInput
            inputRef={(el) => {
              amountInput = el;
            }}
            id="loan-amount"
            value={amountText.value}
            invalid={!!err.amount}
            describedBy={err.amount ? 'loan-amount-err' : undefined}
            onInput={(v) => (amountText.value = v)}
          />
          {err.amount && <FieldError id="loan-amount-err">{err.amount}</FieldError>}
        </FormRow>

        <FormRow label="For" htmlFor="loan-reason">
          <TextInput
            id="loan-reason"
            autoComplete="off"
            autoCapitalize="sentences"
            enterKeyHint="done"
            placeholder="Optional"
            maxLength={120}
            value={reasonText.value}
            onInput={(v) => (reasonText.value = v)}
          />
        </FormRow>

        <FormRow label="On" htmlFor="loan-date">
          <TextInput
            id="loan-date"
            type="date"
            required
            value={dateText.value}
            invalid={!!err.date}
            describedBy={err.date ? 'loan-date-err' : undefined}
            onInput={(v) => (dateText.value = v)}
          />
          {err.date && <FieldError id="loan-date-err">{err.date}</FieldError>}
        </FormRow>

        {!loan && <Hint>Counts as spent on this date. When they pay you back, it’s added to what’s left.</Hint>}

        <FormActions
          left={
            loan && (
              <Button variant="danger" icon="trash" onClick={() => remove(loan)}>
                Delete
              </Button>
            )
          }
        >
          <Button type="submit" variant="primary" icon="check" disabled={busy.value}>
            {loan || converting.value ? 'Save' : 'Write it down'}
          </Button>
        </FormActions>
      </form>
    </BottomSheet>
  );
}
