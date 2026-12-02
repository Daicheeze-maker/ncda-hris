# Tallyx · NCDA HRIS Performance (IPCR/OPCR) — frontend prototype

This is a frontend prototype of the HRIS proposed in the GRP35 study, *The Need for an HRIS for Performance Evaluation and IPCR/OPCR at Naga City Abattoir* (UNC, BSIT).

All names, targets, output figures, and ratings are **sample data**. The prototype is not connected to the city PIS or to any server.

```
npm install
npm run dev        # http://localhost:5180
npm run build
```

To sign in, use any sample account listed on the login page. The password for every sample account is `ncda2026`. "Reset sample data" on the login page restores the starting data.

## Submission

| Requirement | Where |
|---|---|
| Git repository | https://github.com/Daicheeze-maker/ncda-hris |
| Published link | https://daicheeze-maker.github.io/ncda-hris/ (GitHub Pages; every push to `main` rebuilds it through `.github/workflows/deploy.yml`) |
| Design handoff | Submitted separately as a standalone Word document (GRP35_Design_Handoff.docx); not stored in this repository |
| Prompts used | [`docs/PROMPT_LOG.md`](docs/PROMPT_LOG.md): every prompt typed to Claude Code while building the prototype, in order |
| Logo source | Group logo from GRP35 (Dec 2026), `src/assets/tallyx-logo.webp`; favicon `public/favicon.png`. The first shield mark ([Figma](https://www.figma.com/design/NkEDVy3AVQp1EHA8zjaIpK)) is kept in `public/logo-mark-figma-original.svg` |

### How AI was used
- **Claude Code** (Anthropic) wrote and tested the code from the group's research documents, following the master prompt and the group's answers on the open points (see the prompt log).
- **Figma AI** generated the first logo mark (a shield). In December 2026 the group replaced it with its own logo.
- The group decided the scope, answered the open points C1–C9, and reviewed every screen. Requirements trace to the thesis in the table below.

## Scope: what the research supports

The thesis is the source of truth: Chapter 4 (Tables 10, 11, 15), the Challenge-Requirements Matrix, the Survey Form Crosswalk, and the office documents.

| Requirement (thesis) | Where it is in the app |
|---|---|
| FR 1.1 Target and time standard per pit stop, with five-level descriptors | Line leader / Slaughter master › Targets (office head sees all, sets office staff); Employee › My targets |
| FR 1.1 (added) Employee confirms the target | My targets › Confirm target. Editing a target clears the confirmation |
| FR 1.1 (added) Change of assigned station during the period | Targets › Change station. The old target ends and a new one starts |
| FR 1.2 Daily output log per employee, on a phone | Employee › Log output (mobile-first) and My output |
| FR 1.2 (added) Note on delays not caused by the worker | Delay note on the log form |
| FR 1.3 Line leader confirms or corrects output | Team › Confirm output (bulk confirm; corrections need a reason and keep the original figure) |
| FR 2.1 Self-rating 1–5 on Q/E/T, shown with the recorded output and the rubric | My IPCR |
| FR 2.2 Review with a recorded reason; team view | IPCR reviews › review page. A reason is required for every changed score. The self-rating is never overwritten |
| FR 2.3 Added roles | No plus points (office head, 25 Nov 2026): a new task is added to the employee's targets and rated like any other output (Targets › Add target) |
| FR 3.1 Computed semestral average | `src/lib/rating.ts` (average of Q/E/T per output, then the average of outputs) |
| FR 3.2 Fill in the CSC IPCR form | IPCR page › Print (print layout) |
| FR 3.3 OPCR | Office › OPCR: the office head rates each program, project, or activity directly against its success indicators; linked IPCR outputs are shown for reference; weights 50/30/20 |
| FR 3.4 Send for approval and lock after approval | Rater › Send for approval; Office head › Approvals › Approve and lock / Return |
| C5 Approved IPCRs printed and submitted to the City HRMO | Approvals › Approved › Print (one per page, with signature lines) and Mark submitted to HRMO |
| FR 4.1 Summary of ratings, print or export for the City HRMO | Office › Summary of ratings › Print / Export CSV |
| FR 4.2 Flag low ratings, two in a row, and Outstanding | Summary, Approvals, dashboards |
| FR 4.3 Employee views the final rating and running average | Dashboard and My output (pace and the level it projects to); My IPCR |
| FR 5.1 Employee list from the PIS or encoded once | Admin › Employee list › Import from PIS file (CSV) / Encode employee |
| NFR Security: role-based access, record of who changed a rating (RA 10173) | Route guards plus service-layer checks; Office head › Record of changes; Admin › Activity log; 30-minute idle sign-out |

**Roles.** The roles come from the study:

- **Employee:** a line worker, maintenance staff, or administrative staff.
- **Line leader:** rates the line's workers.
- **Slaughter master:** rates the line leaders and the floor sections, and sees the whole floor.
- **Office head:** also the office's head of HR. Approves IPCRs and owns targets, the OPCR, and the summary.
- **System administrator:** the T3 feasibility criterion. Manages the employee list, accounts, and rating rules, but **cannot see ratings**.

**Left out on purpose** (not in the research):

- QR identification.
- General document routing. The only routed document in the study is the IPCR.
- Free-form task management. The study's "tasks" are the targets per pit stop.

Learning and development is also out of scope, as the office head asked.

**Decided by the group:** targets are set by the line leader and the slaughter master (C1, 20 Nov 2026). The employee's rater sets the targets, the slaughter master can set any floor target, and the office head sets targets only for the office staff it rates.

The IPCR is rated once per semester, at the end of the 6-month period, while output is logged daily (C2, group, 20 Nov 2026). The sample IPCRs submitted in November exist only to demo the review and approval flow.

The line leader gives the workers their own scores, based on each worker's performance (C3, group, 20 Nov 2026). On the review page the rater sees the confirmed output and its level on the target matrix, and can apply that level to Efficiency in one click.

The office head can approve and lock an IPCR, or return it for correction with remarks (C4, group, 20 Nov 2026).

Each worker logs daily output and the line leader confirms or corrects it (C7, group, 20 Nov 2026).

**Office head's answers (Google Form, 25 Nov 2026)**, applied to the prototype:
- Retraining after a low rating is arranged by the office head, who prepares a Training Needs Assessment; the City HRMO keeps the record in the employee's 201 file (C6).
- The city IT unit can export the employee list from the PIS (employee number, name, position, section, employment status) after the Data Privacy Officer approves; encoding it by hand also needs approval; the City HRMO updates the list (C9).
- Lowest average for each rating: Outstanding 5, Very Satisfactory 4, Satisfactory 3, Unsatisfactory 2, Poor 1.
- The office has 12 pit stops. Eight names are known; the other four are placeholders.
- The office head sets the targets of the finance, HR, and revenue collection staff.
- No plus points: new tasks are added and rated.
- No team rating: only individual ratings. The team-average panel was removed.
- The OPCR matrix is applied to each program, project, or activity, linked to the office's targets and mandate; it is not computed from the IPCRs. This replaces the group's earlier answer to C8.
- The office will provide a blank IPCR form so the printout can match it.

**Still to be confirmed with the office.** The app labels these where they appear:

- How an average between two levels (for example 4.6) is converted to an adjectival rating.
- Whether the 50/30/20 weights are applied to the OPCR category averages.
- The names of four of the 12 pit stops.
- The layout of the office's own IPCR form.

## Design: green and yellow, Laws of UX and Laws of UI

The theme uses the abattoir's colors:

- Deep green for the navigation and primary actions.
- Yellow as the accent: the active page marker, pending counts, the current workflow step, and the logo tile.
- Status colors are kept separate. Success is a lighter green, warnings are amber-orange, errors are red, and "info" is neutral slate, so that green always means "done".

How each law is applied ([lawsofux.com](https://lawsofux.com), [uilaws.com](https://www.uilaws.com)):

- **Fitts's law:** controls on phones are 44 px tall. "Log output" is a large full-width button. The ± steppers are big, and the 1–5 score buttons are 44 px.
- **Hick's law and choice overload:** each role sees only its own menu (an employee sees 4 items). There is one primary action per page.
- **Jakob's law:** familiar patterns are used: a left sidebar, the account menu at the top right, sortable tables, and breadcrumbs.
- **Miller's law and chunking:** the navigation is grouped (My work / My team / Office / Administration). Tables are paginated, and IPCR outputs are split into panels.
- **Goal-gradient effect:** output progress bars show the rating-level marks and the pace to the end of the period.
- **Zeigarnik effect:** a workflow stepper on every IPCR (Self-rating → Review → Approval → Locked) says who acts next. It also shows a "3 of 3 ratings given" counter.
- **Von Restorff effect and contrast:** the yellow marker and yellow counts are the only bright accents, so pending work stands out.
- **Doherty threshold:** every action gives instant feedback (toasts, live counts).
- **Tesler's law:** the system carries the complexity. It computes averages, pre-fills the accomplishment from confirmed output, and suggests the quantity level from the target matrix.
- **Postel's law:** quantity fields accept anything typed and keep only the digits.
- **Peak-end rule:** submitting ends on a clear confirmation of what happens next.
- **Proximity, common region, consistency, white space, and typography hierarchy:** one panel system, one table component, and one type scale everywhere.

## Code layout

```
src/lib/types.ts        domain model (each entity tagged with its requirement)
src/lib/rating.ts       rating rules: averages, adjectival bands, OPCR weights
src/lib/selectors.ts    derived data (current period, totals, flags)
src/services/store.ts   client store (localStorage). Swap this for the backend
src/services/api.ts     one function per future endpoint, with permission checks
src/data/seed.ts        SAMPLE data only
src/components/         design system (ui.tsx), app shell, IPCR parts
src/pages/              pages by role
```

Pages call only `services/api.ts`. To connect a real backend, replace each function's body with an HTTP call and keep its signature. Permission checks in the frontend are not security: the server must enforce the same rules.
