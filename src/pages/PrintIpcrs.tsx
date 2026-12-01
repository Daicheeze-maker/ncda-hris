// C5: approved IPCRs are printed, signed, and submitted to the City HRMO.
// One IPCR per page, laid out like the CSC IPCR form (outputs, success indicators, actual, Q/E/T/A).
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import { useDB } from '../services/store';
import { useMe } from '../lib/session';
import { recordPrint } from '../services/api';
import { DIM_LABEL, type Dim } from '../lib/types';
import { empById, fmtDate, nameOf, ratingOf, sectionName } from '../lib/selectors';
import { finalQET, fmt, lineAverage } from '../lib/rating';
import { Button, EmptyState, Notice, PageHeader, Panel, useAction } from '../components/ui';

export function PrintIpcrs() {
  const db = useDB();
  const nav = useNavigate();
  const me = useMe();
  const run = useAction();
  const isAdmin = me.role === 'admin';
  const back = isAdmin ? '/' : '/approvals';
  const [params] = useSearchParams();
  const periodId = params.get('period') ?? db.settings.currentPeriodId;
  const ids = params.get('ids')?.split(',').filter(Boolean);
  const period = db.periods.find((p) => p.id === periodId)!;
  const list = db.ipcrs
    .filter((i) => i.periodId === periodId && i.status === 'Approved' && (!ids || ids.includes(i.id)))
    .sort((a, b) => nameOf(db, a.employeeId).localeCompare(nameOf(db, b.employeeId)));
  const head = db.employees.find((e) => e.role === 'office_head');

  return (
    <>
      <div className="no-print">
        <PageHeader title="Print approved IPCRs" description={isAdmin
            ? `${list.length} approved IPCR${list.length === 1 ? '' : 's'} for ${period.label}, one per page. Have them signed and give them to the office head, who records the submission to the City HRMO.`
            : `${list.length} approved IPCR${list.length === 1 ? '' : 's'} for ${period.label}, one per page. Have them signed, submit them to the City HRMO, then record the submission on the Approvals page.`}
          crumbs={isAdmin ? [{ label: 'Administration' }, { label: 'Print IPCRs' }] : [{ label: 'Approvals', to: '/approvals' }, { label: 'Print' }]}
          actions={<><Button icon={<ArrowLeft size={16} />} onClick={() => nav(back)}>Back</Button><Button kind="primary" icon={<Printer size={16} />} disabled={!list.length} onClick={() => { if (run(() => recordPrint(list.map((i) => i.id)))) window.print(); }}>Print</Button></>} />
        {isAdmin && <div className="mb-3"><Notice tone="info">You can see these ratings only because the office head has approved and locked them. Each print is saved in the activity log.</Notice></div>}
        <div className="mb-5"><Notice tone="warn">Prototype: the layout follows the fields of the CSC IPCR form. The office will provide a blank copy of its own IPCR form, and the layout will be matched to it. The data is sample data.</Notice></div>
      </div>
      {!list.length && <Panel><EmptyState title="No approved IPCRs to print" /></Panel>}
      <div className="flex flex-col gap-6">
        {list.map((i) => {
          const e = empById(db, i.employeeId)!;
          const r = ratingOf(db, i);
          const rater = empById(db, e.supervisorId);
          return (
            <article key={i.id} className="rounded border border-line bg-white p-6 text-[12.5px] text-ink [break-after:page] print:rounded-none print:border-0 print:p-0">
              <header className="mb-4 text-center">
                <div className="text-[11px] uppercase tracking-wide text-ink-soft">Republic of the Philippines · City Government of Naga</div>
                <div className="font-semibold">Naga City District Abattoir</div>
                <div className="mt-2 text-[14px] font-semibold">INDIVIDUAL PERFORMANCE COMMITMENT AND REVIEW (IPCR)</div>
              </header>
              <p className="mb-3 leading-relaxed">
                I, <span className="font-semibold underline">{e.name}</span>, {e.position} of the {sectionName(db, e.sectionId)} section, commit to deliver and agree to be rated on the attainment of the following targets in accordance with the indicated measures for the period <span className="font-semibold">{period.label}</span>.
              </p>
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-[#f3f4f6] text-left">
                    <th rowSpan={2} className="border border-[#9aa1ab] px-2 py-1.5">Major final output</th>
                    <th rowSpan={2} className="border border-[#9aa1ab] px-2 py-1.5">Success indicators (targets and measures)</th>
                    <th rowSpan={2} className="border border-[#9aa1ab] px-2 py-1.5">Actual accomplishment</th>
                    <th colSpan={4} className="border border-[#9aa1ab] px-2 py-1 text-center">Rating</th>
                    <th rowSpan={2} className="border border-[#9aa1ab] px-2 py-1.5">Remarks</th>
                  </tr>
                  <tr className="bg-[#f3f4f6]">{['Q', 'E', 'T', 'A'].map((h) => <th key={h} className="w-9 border border-[#9aa1ab] px-1 py-1 text-center">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {i.lines.map((l) => {
                    const t = db.targets.find((x) => x.id === l.targetId)!;
                    const q = finalQET(l);
                    return (
                      <tr key={l.targetId} className="align-top">
                        <td className="border border-[#9aa1ab] px-2 py-1.5">{t.output}</td>
                        <td className="border border-[#9aa1ab] px-2 py-1.5">
                          {t.unit && <div>Target: {t.quantity?.toLocaleString()} {t.unit} in the period</div>}
                          {t.dims.map((d: Dim) => <div key={d}>{DIM_LABEL[d]}: {t.descriptors[d]?.[2] ?? '—'} (3)</div>)}
                        </td>
                        <td className="border border-[#9aa1ab] px-2 py-1.5">{l.actual}</td>
                        {(['q', 'e', 't'] as Dim[]).map((d) => <td key={d} className="num border border-[#9aa1ab] px-1 py-1.5 text-center">{t.dims.includes(d) ? q[d] : ''}</td>)}
                        <td className="num border border-[#9aa1ab] px-1 py-1.5 text-center">{fmt(lineAverage(q, t.dims))}</td>
                        <td className="border border-[#9aa1ab] px-2 py-1.5">{l.reason ?? ''}</td>
                      </tr>
                    );
                  })}
                  <tr className="font-semibold">
                    <td colSpan={6} className="border border-[#9aa1ab] px-2 py-1.5 text-right">Final average rating</td>
                    <td className="num border border-[#9aa1ab] px-1 py-1.5 text-center">{fmt(r.final)}</td>
                    <td className="border border-[#9aa1ab] px-2 py-1.5">{r.band?.label}</td>
                  </tr>
                </tbody>
              </table>
              {(i.raterRemarks || i.approverRemarks) && <p className="mt-3"><span className="font-semibold">Comments and recommendations: </span>{[i.raterRemarks, i.approverRemarks].filter(Boolean).join(' ')}</p>}
              <div className="mt-8 grid grid-cols-3 gap-6 text-center">
                {[
                  ['Ratee', e.name, e.position, fmtDate(i.submittedAt)],
                  ['Rated by', rater?.name ?? '', rater?.position ?? '', fmtDate(i.reviewedAt)],
                  ['Approved by', head?.name ?? '', head?.position ?? '', fmtDate(i.approvedAt)],
                ].map(([role, name, pos, date]) => (
                  <div key={role}>
                    <div className="mb-8 text-left text-[11.5px] text-ink-soft">{role}:</div>
                    <div className="border-t border-ink pt-1 font-semibold">{name}</div>
                    <div className="text-[11.5px] text-ink-soft">{pos}</div>
                    <div className="text-[11.5px] text-ink-soft">Date: {date}</div>
                  </div>
                ))}
              </div>
              <p className="mt-6 text-[10.5px] text-ink-mute">Legend: Q quality, E efficiency, T timeliness, A average. 5 Outstanding · 4 Very Satisfactory · 3 Satisfactory · 2 Unsatisfactory · 1 Poor. Generated by Tallyx, the NCDA HRIS prototype (sample data) · {i.id}</p>
            </article>
          );
        })}
      </div>
    </>
  );
}
