import { useRef, useState } from 'react';
import { Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { useDB } from '../services/store';
import { useMe } from '../lib/session';
import { addPeriod, importEmployees, removePitStop, saveEmployee, savePitStop, saveSection, saveSettings, setAccount, setPeriodStatus } from '../services/api';
import type { Employee, PitStop, RatingBand, Role, Section } from '../lib/types';
import { ROLE_LABEL } from '../lib/types';
import { fmtDate, nameOf, sectionName, stopName } from '../lib/selectors';
import { Badge, Button, ConfirmDialog, DataTable, Dialog, EmptyState, Field, FilterBar, Input, Notice, PageHeader, Panel, Select, useAction } from '../components/ui';

const ROLES: Role[] = ['employee', 'line_leader', 'slaughter_master', 'office_head', 'admin'];

// ---- employee list (FR 5.1) --------------------------------------------------------------------------
export function AdminEmployees() {
  const db = useDB();
  const run = useAction();
  const [q, setQ] = useState('');
  const [section, setSection] = useState('all');
  const [edit, setEdit] = useState<{ e: Employee; isNew: boolean } | null>(null);
  const [imp, setImp] = useState<{ rows: { pisNo: string; name: string; position: string; sectionId: string }[]; errors: string[] } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const rows = db.employees.filter((e) => (section === 'all' || e.sectionId === section) && (!q || `${e.name} ${e.pisNo} ${e.position}`.toLowerCase().includes(q.toLowerCase())));
  const blank: Employee = { id: '', pisNo: '', name: '', position: '', sectionId: db.sections[0].id, pitStopId: null, supervisorId: null, role: 'employee', active: true, source: 'Encoded' };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const text = await f.text();
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const errors: string[] = []; const out: { pisNo: string; name: string; position: string; sectionId: string }[] = [];
    const split = (l: string) => (l.match(/("([^"]|"")*"|[^,]*)(,|$)/g) ?? []).map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"').trim()).filter((_, i, a) => i < a.length - 1 || _ !== '');
    lines.slice(1).forEach((l, i) => {
      const [pisNo, name, position, sec] = split(l);
      const s = db.sections.find((x) => x.name.toLowerCase() === (sec ?? '').toLowerCase() || x.id === sec);
      if (!pisNo || !name || !position) errors.push(`Row ${i + 2}: PIS number, name, and position are required.`);
      else if (!s) errors.push(`Row ${i + 2}: section “${sec}” is not in the section list.`);
      else out.push({ pisNo, name, position, sectionId: s.id });
    });
    if (!/pis/i.test(lines[0] ?? '')) errors.unshift('The first row must be the header: PIS number, Name, Position, Section.');
    setImp({ rows: out, errors });
    if (file.current) file.current.value = '';
  };

  return (
    <>
      <PageHeader title="Employee list" description="Employees who are rated in the system. Import the list from a PIS export, or encode an employee once. Records keep the PIS number so they can be matched later."
        crumbs={[{ label: 'Administration' }, { label: 'Employee list' }]}
        actions={<>
          <input ref={file} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          <Button icon={<Upload size={16} />} onClick={() => file.current?.click()}>Import from PIS file</Button>
          <Button kind="primary" icon={<Plus size={16} />} onClick={() => setEdit({ e: blank, isNew: true })}>Encode employee</Button>
        </>} />
      <Panel pad={false}>
        <FilterBar>
          <div className="relative sm:w-72"><Search size={15} className="absolute left-3 top-3 text-ink-mute" /><Input aria-label="Search" placeholder="Search name, PIS number, or position" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <Select aria-label="Section" className="sm:w-60" value={section} onChange={(e) => setSection(e.target.value)}><option value="all">All sections</option>{db.sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
          <span className="text-[14px] text-ink-mute sm:ml-auto">{rows.length} of {db.employees.length} · {db.employees.filter((e) => e.active).length} active</span>
        </FilterBar>
        <DataTable rows={rows} rowKey={(e) => e.id} pageSize={20} mobileTitle={(e) => e.name} initialSort={{ key: 'n', dir: 'asc' }} empty={<EmptyState title="No employees match" />}
          columns={[
            { key: 'pis', header: 'PIS no.', cell: (e) => <span className="num text-[14px]">{e.pisNo}</span>, sort: (e) => e.pisNo },
            { key: 'n', header: 'Name', cell: (e) => <div><div className="font-medium">{e.name}</div><div className="text-[14px] text-ink-mute">{e.position}</div></div>, sort: (e) => e.name, hideOnMobile: true },
            { key: 's', header: 'Section · pit stop', cell: (e) => <span className="text-[14px]">{sectionName(db, e.sectionId)}{e.pitStopId && <span className="text-ink-mute"> · {stopName(db, e.pitStopId)}</span>}</span>, sort: (e) => e.sectionId },
            { key: 'r', header: 'Rater', cell: (e) => <span className="text-[14px]">{nameOf(db, e.supervisorId)}</span>, hideOnMobile: true },
            { key: 'src', header: 'Source', cell: (e) => <Badge tone={e.source === 'PIS import' ? 'info' : 'neutral'}>{e.source}</Badge> },
            { key: 'st', header: 'Status', cell: (e) => <Badge tone={e.active ? 'ok' : 'neutral'}>{e.active ? 'Active' : 'Inactive'}</Badge>, sort: (e) => (e.active ? 0 : 1) },
            { key: 'a', header: <span className="sr-only">Edit</span>, cell: (e) => <Button size="sm" kind="ghost" icon={<Pencil size={14} />} onClick={(ev) => { ev.stopPropagation(); setEdit({ e: { ...e }, isNew: false }); }}>Edit</Button>, className: 'text-right' },
          ]} />
      </Panel>
      {edit && <EmployeeDialog initial={edit.e} isNew={edit.isNew} onClose={() => setEdit(null)} onSave={(e) => run(() => saveEmployee(e, edit.isNew), edit.isNew ? 'Employee encoded and account created.' : 'Employee record saved.') && setEdit(null)} />}
      <Dialog open={!!imp} onClose={() => setImp(null)} title="Import employee list" wide
        footer={<><Button onClick={() => setImp(null)}>Cancel</Button><Button kind="primary" disabled={!imp?.rows.length} onClick={() => { if (!imp) return; let res = { added: 0, updated: 0 }; if (run(() => { res = importEmployees(imp.rows); })) { setImp(null); run(() => {}, `${res.added} added, ${res.updated} updated.`); } }}>Import {imp?.rows.length ?? 0} rows</Button></>}>
        <div className="flex flex-col gap-3">
          <p className="text-sm text-ink-soft">Rows with a PIS number already in the list update that employee; new PIS numbers are added as employees with an account. Raters and pit stops are set afterwards.</p>
          {imp?.errors.length ? <Notice tone="bad" title={`${imp.errors.length} row(s) will be skipped`}><ul className="list-disc pl-4">{imp.errors.slice(0, 8).map((x) => <li key={x}>{x}</li>)}</ul></Notice> : null}
          {imp?.rows.length ? (
            <div className="max-h-64 overflow-auto rounded border border-line"><table className="w-full text-[14px]"><thead><tr className="bg-[#f8f9fa] text-left text-ink-soft"><th className="px-3 py-2">PIS no.</th><th className="px-3 py-2">Name</th><th className="px-3 py-2">Position</th><th className="px-3 py-2">Section</th><th className="px-3 py-2">Result</th></tr></thead>
              <tbody>{imp.rows.map((r) => <tr key={r.pisNo} className="border-t border-line"><td className="num px-3 py-1.5">{r.pisNo}</td><td className="px-3 py-1.5">{r.name}</td><td className="px-3 py-1.5">{r.position}</td><td className="px-3 py-1.5">{sectionName(db, r.sectionId)}</td><td className="px-3 py-1.5">{db.employees.some((e) => e.pisNo === r.pisNo) ? <Badge tone="info">Update</Badge> : <Badge tone="ok">New</Badge>}</td></tr>)}</tbody></table></div>
          ) : <EmptyState title="No valid rows found" />}
          <p className="text-[14px] text-ink-mute">Expected columns: PIS number, Name, Position, Section (as named in Sections and pit stops). The city IT unit can export the employee number, name, position, section or assignment, and employment status from the PIS, after the Data Privacy Officer approves; encoding the list by hand also needs approval first. The City HRMO keeps the list up to date (office head, 25 Nov 2026).</p>
        </div>
      </Dialog>
    </>
  );
}

function EmployeeDialog({ initial, isNew, onClose, onSave }: { initial: Employee; isNew: boolean; onClose: () => void; onSave: (e: Employee) => void }) {
  const db = useDB();
  const [e, setE] = useState(initial);
  const upd = (p: Partial<Employee>) => setE((x) => ({ ...x, ...p }));
  const raters = db.employees.filter((x) => x.active && x.id !== e.id && x.role !== 'employee');
  return (
    <Dialog open onClose={onClose} wide title={isNew ? 'Encode employee' : `Edit · ${initial.name}`} footer={<><Button onClick={onClose}>Cancel</Button><Button kind="primary" onClick={() => onSave(e)}>Save</Button></>}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="PIS number" htmlFor="ep" required><Input id="ep" className="num" value={e.pisNo} disabled={!isNew && e.source === 'PIS import'} onChange={(x) => upd({ pisNo: x.target.value })} /></Field>
        <Field label="Full name" htmlFor="en" required><Input id="en" value={e.name} onChange={(x) => upd({ name: x.target.value })} /></Field>
        <Field label="Position" htmlFor="eo" required><Input id="eo" value={e.position} onChange={(x) => upd({ position: x.target.value })} /></Field>
        <Field label="Section" htmlFor="es"><Select id="es" value={e.sectionId} onChange={(x) => upd({ sectionId: x.target.value, pitStopId: null })}>{db.sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
        <Field label="Pit stop" htmlFor="et" hint="Station changes during a period are made on the office head's Targets page."><Select id="et" value={e.pitStopId ?? ''} onChange={(x) => upd({ pitStopId: x.target.value || null })}><option value="">None</option>{db.pitStops.filter((s) => s.sectionId === e.sectionId).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
        <Field label="Rater" htmlFor="er"><Select id="er" value={e.supervisorId ?? ''} onChange={(x) => upd({ supervisorId: x.target.value || null })}><option value="">None</option>{raters.map((r) => <option key={r.id} value={r.id}>{r.name} · {r.position}</option>)}</Select></Field>
        <Field label="Role in the system" htmlFor="ero"><Select id="ero" value={e.role} onChange={(x) => upd({ role: x.target.value as Role })}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Select></Field>
        <Field label="Status" htmlFor="ea"><Select id="ea" value={e.active ? '1' : '0'} onChange={(x) => upd({ active: x.target.value === '1' })}><option value="1">Active</option><option value="0">Inactive (separated or transferred)</option></Select></Field>
      </div>
    </Dialog>
  );
}

// ---- accounts and roles (NFR Security) ---------------------------------------------------------------------
export function AdminAccounts() {
  const db = useDB();
  const me = useMe();
  const run = useAction();
  const [role, setRole] = useState('all');
  const [q, setQ] = useState('');
  const [ask, setAsk] = useState<{ id: string; active: boolean } | null>(null);
  // a role change asks first: it changes what the person can see (error prevention)
  const [askRole, setAskRole] = useState<{ id: string; from: Role; to: Role } | null>(null);
  const rows = db.accounts.filter((a) => (role === 'all' || a.role === role) && (!q || `${a.username} ${nameOf(db, a.employeeId)}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <>
      <PageHeader title="Accounts and roles" description="A role decides what a person can see. Ratings are visible only to the employee, the rater, the slaughter master for floor sections, and the office head. The system administrator manages accounts and sees ratings only when printing IPCRs the office head has already approved."
        crumbs={[{ label: 'Administration' }, { label: 'Accounts and roles' }]} />
      <div className="flex flex-col gap-5">
        <Panel title="What each role can do" pad={false}>
          <div className="relative overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600" tabIndex={0} role="region" aria-label="What each role can do (scroll sideways on small screens)"><table className="w-full min-w-[640px] text-[14px]">
            <thead><tr className="border-b border-line bg-[#f8f9fa] text-left text-ink-soft"><th className="px-3 py-2 font-semibold">Function</th>{ROLES.map((r) => <th key={r} className="px-3 py-2 font-semibold">{ROLE_LABEL[r]}</th>)}</tr></thead>
            <tbody>{[
              ['Log own output, confirm targets, self-rate', [1, 1, 1, 0, 1]],
              ['Confirm or correct the team\'s output', [0, 1, 1, 1, 0]],
              ['Review IPCRs of direct reports', [0, 1, 1, 1, 0]],
              ['See ratings of floor sections', [0, 0, 1, 1, 0]],
              ['Set targets, approve IPCRs, OPCR, summary', [0, 0, 0, 1, 0]],
              ['Employee list, accounts, rating rules', [0, 0, 0, 0, 1]],
              ['Print approved IPCRs (each print is logged)', [0, 0, 0, 1, 1]],
            ].map(([f, v]) => <tr key={f as string} className="border-b border-line last:border-0"><td className="px-3 py-2">{f as string}</td>{(v as number[]).map((x, i) => <td key={i} className="px-3 py-2">{x ? <Badge tone="ok">Yes</Badge> : <span className="text-ink-mute">—</span>}</td>)}</tr>)}</tbody>
          </table></div>
          <p className="border-t border-line px-4 py-2.5 text-[14px] text-ink-mute">Line leaders, the slaughter master, and the office head review only the employees assigned to them as rater. These checks must also be enforced by the server.</p>
        </Panel>
        <Panel pad={false}>
          <FilterBar>
            <div className="relative sm:w-64"><Search size={15} className="absolute left-3 top-3 text-ink-mute" /><Input aria-label="Search" placeholder="Search name or username" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <Select aria-label="Role" className="sm:w-56" value={role} onChange={(e) => setRole(e.target.value)}><option value="all">All roles</option>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Select>
          </FilterBar>
          <DataTable rows={rows} rowKey={(a) => a.employeeId} pageSize={20} mobileTitle={(a) => nameOf(db, a.employeeId)} initialSort={{ key: 'n', dir: 'asc' }}
            columns={[
              { key: 'u', header: 'Username', cell: (a) => <span className="num text-[14px]">{a.username}</span>, sort: (a) => a.username },
              { key: 'n', header: 'Name', cell: (a) => nameOf(db, a.employeeId), sort: (a) => nameOf(db, a.employeeId), hideOnMobile: true },
              { key: 'r', header: 'Role', cell: (a) => <Select aria-label={`Role of ${a.username}`} className="h-8 w-48 text-[14px]" value={a.role} disabled={a.employeeId === me.id} onChange={(e) => setAskRole({ id: a.employeeId, from: a.role, to: e.target.value as Role })}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Select> },
              { key: 's', header: 'Status', cell: (a) => <Badge tone={a.active ? 'ok' : 'neutral'}>{a.active ? 'Active' : 'Deactivated'}</Badge>, sort: (a) => (a.active ? 0 : 1) },
              { key: 'x', header: <span className="sr-only">Action</span>, className: 'text-right', cell: (a) => a.employeeId === me.id ? <span className="text-[14px] text-ink-mute">You</span> : <Button size="sm" kind={a.active ? 'ghost' : 'secondary'} onClick={() => setAsk({ id: a.employeeId, active: !a.active })}>{a.active ? 'Deactivate' : 'Reactivate'}</Button> },
            ]} />
        </Panel>
      </div>
      <ConfirmDialog open={!!ask} onClose={() => setAsk(null)} title={ask?.active ? 'Reactivate account?' : 'Deactivate account?'} confirmLabel={ask?.active ? 'Reactivate' : 'Deactivate'} tone={ask?.active ? 'primary' : 'danger'}
        onConfirm={() => { if (ask && run(() => setAccount(ask.id, { active: ask.active }), ask.active ? 'Account reactivated.' : 'Account deactivated.')) setAsk(null); }}>
        {ask?.active ? 'The person can sign in again.' : `${nameOf(db, ask?.id)} will no longer be able to sign in. Records and ratings are kept.`}
      </ConfirmDialog>
      <ConfirmDialog open={!!askRole} onClose={() => setAskRole(null)} title="Change this person's role?" confirmLabel="Change role"
        onConfirm={() => { if (askRole && run(() => setAccount(askRole.id, { role: askRole.to }), 'Role changed.')) setAskRole(null); }}>
        {askRole && <>{nameOf(db, askRole.id)} will change from <b>{ROLE_LABEL[askRole.from]}</b> to <b>{ROLE_LABEL[askRole.to]}</b>. This changes which pages and ratings they can see.</>}
      </ConfirmDialog>
    </>
  );
}

// ---- sections and pit stops -------------------------------------------------------------------------------
export function AdminStructure() {
  const db = useDB();
  const run = useAction();
  const [sec, setSec] = useState<Section | null>(null);
  const [stop, setStop] = useState<PitStop | null>(null);
  const [del, setDel] = useState<PitStop | null>(null);
  return (
    <>
      <PageHeader title="Sections and pit stops" description="Sections follow the office's IPCR matrices. Pit stops are the stations of the slaughter line; their exact number and names are still to be confirmed with the office."
        crumbs={[{ label: 'Administration' }, { label: 'Sections and pit stops' }]} actions={<Button kind="primary" icon={<Plus size={16} />} onClick={() => setSec({ id: '', name: '', floor: false })}>Add section</Button>} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {db.sections.map((s) => {
          const stops = db.pitStops.filter((p) => p.sectionId === s.id).sort((a, b) => a.order - b.order);
          return (
            <Panel key={s.id} title={<span className="flex items-center gap-2">{s.name}<Badge tone={s.floor ? 'info' : 'neutral'}>{s.floor ? 'Slaughter floor' : 'Office'}</Badge></span>}
              actions={<><Button size="sm" kind="ghost" icon={<Pencil size={14} />} onClick={() => setSec({ ...s })}>Edit</Button><Button size="sm" kind="ghost" icon={<Plus size={14} />} onClick={() => setStop({ id: '', sectionId: s.id, name: '', order: stops.length + 1 })}>Pit stop</Button></>}>
              <div className="mb-2 text-[14px] text-ink-mute">{db.employees.filter((e) => e.sectionId === s.id && e.active).length} active employees</div>
              {stops.length ? (
                <ol className="divide-y divide-line rounded border border-line">{stops.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm"><span><span className="num mr-2 text-ink-mute">{p.order}</span>{p.name}</span>
                    <span className="flex gap-1"><Button size="sm" kind="ghost" aria-label={`Edit ${p.name}`} icon={<Pencil size={14} />} onClick={() => setStop({ ...p })} /><Button size="sm" kind="ghost" aria-label={`Remove ${p.name}`} icon={<Trash2 size={14} />} onClick={() => setDel(p)} /></span></li>
                ))}</ol>
              ) : <p className="text-sm text-ink-mute">No pit stops. Employees of this section are rated on outputs that are not counted daily.</p>}
            </Panel>
          );
        })}
      </div>
      <Dialog open={!!sec} onClose={() => setSec(null)} title={sec?.id ? 'Edit section' : 'Add section'} footer={<><Button onClick={() => setSec(null)}>Cancel</Button><Button kind="primary" onClick={() => sec && run(() => saveSection(sec), 'Section saved.') && setSec(null)}>Save</Button></>}>
        <div className="flex flex-col gap-4">
          <Field label="Name" htmlFor="sn" required><Input id="sn" value={sec?.name ?? ''} onChange={(e) => setSec((s) => s && { ...s, name: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-brand-700" checked={!!sec?.floor} onChange={(e) => setSec((s) => s && { ...s, floor: e.target.checked })} /> Part of the slaughter floor (overseen by the slaughter master)</label>
        </div>
      </Dialog>
      <Dialog open={!!stop} onClose={() => setStop(null)} title={stop?.id ? 'Edit pit stop' : 'Add pit stop'} footer={<><Button onClick={() => setStop(null)}>Cancel</Button><Button kind="primary" onClick={() => stop && run(() => savePitStop(stop), 'Pit stop saved.') && setStop(null)}>Save</Button></>}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_100px]">
          <Field label="Name" htmlFor="pn" required><Input id="pn" value={stop?.name ?? ''} onChange={(e) => setStop((s) => s && { ...s, name: e.target.value })} /></Field>
          <Field label="Order" htmlFor="po"><Input id="po" inputMode="numeric" value={stop?.order ?? ''} onChange={(e) => setStop((s) => s && { ...s, order: Number(e.target.value.replace(/\D/g, '')) || 0 })} /></Field>
        </div>
      </Dialog>
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} title={`Remove ${del?.name}?`} confirmLabel="Remove" tone="danger" onConfirm={() => { if (del && run(() => removePitStop(del.id), 'Pit stop removed.')) setDel(null); }}>
        A pit stop that is used by a target or an employee cannot be removed.
      </ConfirmDialog>
    </>
  );
}

// ---- periods and rating rules ------------------------------------------------------------------------------
export function AdminPeriods() {
  const db = useDB();
  const run = useAction();
  const [bands, setBands] = useState<RatingBand[]>(db.settings.bands.map((b) => ({ ...b })));
  const [w, setW] = useState({ ...db.settings.opcrWeights });
  const [ask, setAsk] = useState<{ id: string; status: 'Open' | 'Closed' } | null>(null);
  const periods = [...db.periods].sort((a, b) => b.start.localeCompare(a.start));
  return (
    <>
      <PageHeader title="Periods and rating rules" description="The SPMS rating period is semestral. Adjectival ranges and OPCR weights are set here so they match the office's own rules."
        crumbs={[{ label: 'Administration' }, { label: 'Periods and rating rules' }]} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel title="Rating periods" pad={false} actions={<Button size="sm" icon={<Plus size={14} />} onClick={() => run(() => addPeriod(), 'Next period added.')}>Add next period</Button>}>
          <ul className="divide-y divide-line">{periods.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div><div className="text-sm font-medium">{p.label}</div><div className="text-[14px] text-ink-mute">{fmtDate(p.start)} to {fmtDate(p.end)}{db.settings.currentPeriodId === p.id && ' · current'}</div></div>
              <div className="flex items-center gap-2"><Badge tone={p.status === 'Open' ? 'ok' : 'neutral'}>{p.status}</Badge>
                <Button size="sm" kind="ghost" onClick={() => setAsk({ id: p.id, status: p.status === 'Open' ? 'Closed' : 'Open' })}>{p.status === 'Open' ? 'Close' : 'Open'}</Button></div>
            </li>
          ))}</ul>
          <p className="border-t border-line px-4 py-2.5 text-[14px] text-ink-mute">Opening a period makes it the current one. Employees cannot log output in a closed period.</p>
        </Panel>
        <Panel title="Adjectival rating ranges">
          <Notice tone="warn">Lowest average for each rating as given by the office head on 25 Nov 2026: Outstanding 5, Very Satisfactory 4, Satisfactory 3, Unsatisfactory 2, Poor 1. How an average between two levels (for example 4.6) is converted is still to be confirmed.</Notice>
          <div className="mt-3 flex flex-col gap-2">
            {bands.map((b, i) => (
              <div key={b.score} className="grid grid-cols-[32px_1fr_110px] items-center gap-3">
                <span className="num text-center">{b.score}</span><span className="text-sm">{b.label}</span>
                <Input aria-label={`${b.label} from`} inputMode="decimal" className="num h-9" value={b.min} disabled={b.score === 1} onChange={(e) => setBands((xs) => xs.map((x, k) => (k === i ? { ...x, min: Number(e.target.value) } : x)))} />
              </div>
            ))}
            <p className="text-[14px] text-ink-mute">Each number is the lowest average for that rating.</p>
          </div>
          <div className="mt-4 border-t border-line pt-4">
            <div className="mb-2 text-[14px] font-medium">OPCR weights (%)</div>
            <div className="grid grid-cols-3 gap-3">
              {(['core', 'support', 'admin'] as const).map((k) => <Field key={k} label={k === 'core' ? 'Core' : k === 'support' ? 'Support' : 'Administration'} htmlFor={`w${k}`}><Input id={`w${k}`} inputMode="numeric" className="num" value={w[k]} onChange={(e) => setW((x) => ({ ...x, [k]: Number(e.target.value.replace(/\D/g, '')) || 0 }))} /></Field>)}
            </div>
          </div>
          <div className="mt-4 flex justify-end"><Button kind="primary" onClick={() => run(() => saveSettings(bands, w), 'Rating rules saved.')}>Save rating rules</Button></div>
        </Panel>
      </div>
      <ConfirmDialog open={!!ask} onClose={() => setAsk(null)} title={ask?.status === 'Open' ? 'Open this period?' : 'Close this period?'} confirmLabel={ask?.status === 'Open' ? 'Open period' : 'Close period'}
        onConfirm={() => { if (ask && run(() => setPeriodStatus(ask.id, ask.status), `Period ${ask.status === 'Open' ? 'opened' : 'closed'}.`)) setAsk(null); }}>
        {ask?.status === 'Open' ? 'It becomes the current period for logging and rating.' : 'Employees will no longer be able to log output for it.'}
      </ConfirmDialog>
    </>
  );
}
