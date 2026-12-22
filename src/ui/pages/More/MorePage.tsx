import { totalOwed } from '../../../domain/loans';
import { formatFils } from '../../../domain/money';
import { href } from '../../../state/router';
import { loans } from '../../../state/store';
import { LinkRow } from '../../components/LinkRow';
import { TopBar } from '../../components/TopBar';

export function MorePage() {
  const owed = totalOwed(loans.value);
  return (
    <div class="screen">
      <TopBar title="More" />
      <nav class="section" aria-label="More">
        <LinkRow href={href('monthly')} icon="repeat" hint="each cycle">
          Monthly items
        </LinkRow>
        <LinkRow href={href('loans')} icon="people" hint={owed > 0 ? `${formatFils(owed)} owed` : undefined}>
          Loans
        </LinkRow>
        <LinkRow href={href('reports')} icon="report" hint="cycle & year">
          Reports
        </LinkRow>
        <LinkRow href={href('settings')} icon="gear">
          Settings
        </LinkRow>
      </nav>
    </div>
  );
}
