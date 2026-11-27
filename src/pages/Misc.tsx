import { Link } from 'react-router-dom';
import { ShieldAlert, Compass } from 'lucide-react';
import { useDB } from '../services/store';
import { useMe } from '../lib/session';
import { ROLE_LABEL } from '../lib/types';
import { nameOf, sectionName, stopName } from '../lib/selectors';
import { Button, EmptyState, PageHeader, Panel } from '../components/ui';

export function Profile() {
  const db = useDB();
  const me = useMe();
  const acc = db.accounts.find((a) => a.employeeId === me.id);
  const rows: [string, string][] = [
    ['Name', me.name], ['PIS number', me.pisNo], ['Position', me.position], ['Section', sectionName(db, me.sectionId)],
    ['Assigned pit stop', stopName(db, me.pitStopId)], ['Rater', nameOf(db, me.supervisorId)], ['Role in this system', ROLE_LABEL[me.role]],
    ['Username', acc?.username ?? '—'], ['Record source', me.source],
  ];
  return (
    <>
      <PageHeader title="My profile" description="Your record comes from the city's Personnel Information System. Ask the system administrator to correct any detail." />
      <Panel pad={false} className="max-w-2xl">
        <dl className="divide-y divide-line">
          {rows.map(([k, v]) => <div key={k} className="grid grid-cols-1 gap-0.5 px-4 py-3 sm:grid-cols-[200px_1fr]"><dt className="text-[13px] text-ink-mute">{k}</dt><dd className="text-sm">{v}</dd></div>)}
        </dl>
      </Panel>
    </>
  );
}

export function Unauthorized() {
  return (
    <Panel className="mx-auto mt-6 max-w-lg">
      <EmptyState icon={<ShieldAlert size={30} strokeWidth={1.5} />} title="You do not have access to this page" action={<Link to="/"><Button kind="primary">Go to dashboard</Button></Link>}>
        Access depends on your role. Ratings are shown only to the employee, the rater, and the approving officer.
      </EmptyState>
    </Panel>
  );
}

export function NotFound() {
  return (
    <Panel className="mx-auto mt-6 max-w-lg">
      <EmptyState icon={<Compass size={30} strokeWidth={1.5} />} title="Page not found" action={<Link to="/"><Button kind="primary">Go to dashboard</Button></Link>}>The page you opened does not exist.</EmptyState>
    </Panel>
  );
}
