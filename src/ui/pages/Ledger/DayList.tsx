import { dayLabel } from '../../../domain/dates';
import { ENTRY_TYPES } from '../../../domain/entryTypes';
import { entryLabel, isLoanEntry } from '../../../domain/loans';
import type { DayGroup } from '../../../domain/totals';
import type { Entry } from '../../../domain/types';
import { Amount } from '../../components/Amount';
import { EntryRow } from '../../components/EntryRow';
import { Icon, type IconName } from '../../components/Icon';

/** The small mark beside entries that aren't plain spending or saving. */
function tagIcon(e: Entry): IconName | null {
  if (e.salary) return 'wallet';
  if (e.recurringId) return 'repeat';
  return isLoanEntry(e) ? 'people' : null;
}

/** A cycle's entries, one ruled block per day, newest day first. */
export function DayList({ groups, onEdit }: { groups: DayGroup[]; onEdit: (entry: Entry) => void }) {
  return (
    <section aria-label="Entries">
      {groups.map((g) => (
        <section class="day" key={g.date} aria-labelledby={`day-${g.date}`}>
          <h3 class="day-head" id={`day-${g.date}`}>
            <span>{dayLabel(g.date)}</span>
            {g.entries.length > 1 && g.totalFils > 0 && <Amount fils={g.totalFils} unit={false} />}
          </h3>
          <ul>
            {g.entries.map((e) => {
              const icon = tagIcon(e);
              return (
                <li key={e.id}>
                  <EntryRow
                    type={e.type}
                    amountFils={e.amountFils}
                    onClick={() => onEdit(e)}
                    srText={`(${ENTRY_TYPES[e.type].srLabel}${e.recurringId ? ', monthly' : ''}${e.salary ? ', salary' : ''})`}
                    tag={
                      icon && (
                        <span class="entry-tag" aria-hidden="true">
                          <Icon name={icon} />
                        </span>
                      )
                    }
                  >
                    {entryLabel(e)}
                  </EntryRow>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </section>
  );
}
