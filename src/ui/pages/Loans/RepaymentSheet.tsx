import { signal } from '@preact/signals';
import { isValidDate } from '../../../domain/dates';
import { entryLabel, maxRepayment, type Loan } from '../../../domain/loans';
import { shortDate } from '../../../domain/markdown';
import { amountError, filsToPlain, formatFils, parseFils } from '../../../domain/money';
import type { Entry } from '../../../domain/types';
import { addEntry, removeEntry, today, updateEntry } from '../../../state/store';
import { BottomSheet } from '../../components/BottomSheet';
import { Button } from '../../components/Button';
import { FormActions, FormRow, Hint } from '../../components/Form';
import { AmountInput, FieldError, TextInput } from '../../components/TextInput';
import { showToast } from '../../components/Toast';

/** The loan being paid back, and the repayment when editing one. */
const target = signal<{ loan: Loan; repayment?: Entry } | null>(null);
const amountText = signal('');
const dateText = signal('');
const errors = signal<{ amount?: string; date?: string }>({});
const busy = signal(false);

let dialog: HTMLDialogElement | null = null;
let amountInput: HTMLInputElement | null = null;

/** Opens "paid back" for the full amount still owed (change it for a part payment), or a repayment to edit. */
export function openRepayment(loan: Loan, repayment?: Entry) {
  target.value = { loan, repayment };
  amountText.value = filsToPlain(repayment?.amountFils ?? loan.outstandingFils);
  dateText.value = repayment?.date ?? today.value;
  errors.value = {};
  if (!dialog || dialog.open) return;
  dialog.showModal();
}

async function remove(repayment: Entry) {
  dialog?.close();
  const undo = await removeEntry(repayment);
  showToast(`Crossed out “${entryLabel(repayment)}”`, { actionLabel: 'Undo', action: undo });
}

export function RepaymentSheet({ onSaved }: { onSaved?: (date: string) => void }) {
  const loan = target.value?.loan;
  const repayment = target.value?.repayment;
  const err = errors.value;
  const max = loan ? maxRepayment(loan, repayment) : 0;
  const typed = parseFils(amountText.value);
  const after = typed === null ? null : max - typed;

  const save = async (e: Event) => {
    e.preventDefault();
    if (busy.value || !loan) return;
    const date = dateText.value;
    const errs: typeof errors.value = {};
    if (typed === null) errs.amount = amountText.value.trim() ? amountError('20 or 12.500') : 'How much did they pay back?';
    else if (typed > max) errs.amount = `They only owe ${formatFils(max)}`;
    if (!isValidDate(date)) errs.date = 'Pick a date';
    else if (date < loan.entry.date) errs.date = `You lent it on ${shortDate(loan.entry.date)}`;
    errors.value = errs;
    if (errs.amount) return amountInput?.focus();
    if (errs.date) return;

    busy.value = true;
    try {
      if (repayment) await updateEntry({ ...repayment, amountFils: typed!, date });
      else {
        const { person, description, id: loanId } = loan.entry;
        await addEntry({ amountFils: typed!, date, type: 'repaid', person, description, loanId });
      }
      showToast(repayment ? 'Saved' : `${formatFils(typed!)} back from ${loan.entry.person}`);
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
      title={loan ? `${loan.entry.person} paid back` : 'Paid back'}
      dialogRef={(el) => {
        dialog = el;
      }}
      onClose={() => {
        target.value = null;
      }}
    >
      <form onSubmit={save} noValidate>
        <FormRow label="Amount" htmlFor="repay-amount">
          <AmountInput
            inputRef={(el) => {
              amountInput = el;
            }}
            id="repay-amount"
            value={amountText.value}
            invalid={!!err.amount}
            describedBy={err.amount ? 'repay-amount-err' : 'repay-after'}
            onInput={(v) => (amountText.value = v)}
          />
          {err.amount && <FieldError id="repay-amount-err">{err.amount}</FieldError>}
          {!err.amount && after !== null && after >= 0 && (
            <Hint id="repay-after">{after === 0 ? 'That settles the loan.' : `They’ll still owe ${formatFils(after)}.`}</Hint>
          )}
        </FormRow>

        <FormRow label="On" htmlFor="repay-date">
          <TextInput
            id="repay-date"
            type="date"
            required
            value={dateText.value}
            invalid={!!err.date}
            describedBy={err.date ? 'repay-date-err' : undefined}
            onInput={(v) => (dateText.value = v)}
          />
          {err.date && <FieldError id="repay-date-err">{err.date}</FieldError>}
        </FormRow>

        <Hint>Goes back into what’s left in the cycle of this date.</Hint>

        <FormActions
          left={
            repayment && (
              <Button variant="danger" icon="trash" onClick={() => remove(repayment)}>
                Delete
              </Button>
            )
          }
        >
          <Button type="submit" variant="primary" icon="check" disabled={busy.value}>
            {repayment ? 'Save' : 'Paid back'}
          </Button>
        </FormActions>
      </form>
    </BottomSheet>
  );
}
