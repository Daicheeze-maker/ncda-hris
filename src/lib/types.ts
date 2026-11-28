// Domain model for the proposed IPCR/OPCR module.
// Every entity traces to a requirement in the GRP35 study (see README "Feature-to-research map").

export type Role = 'employee' | 'line_leader' | 'slaughter_master' | 'office_head' | 'admin';

export const ROLE_LABEL: Record<Role, string> = {
  employee: 'Employee',
  line_leader: 'Line leader',
  slaughter_master: 'Slaughter master',
  office_head: 'Office head (HR)',
  admin: 'System administrator',
};

export interface Section {
  id: string;
  name: string;
  floor: boolean; // part of the slaughter floor (overseen by the slaughter master)
}

/** A station on the slaughter line ("pit stop"), or a post for non-floor sections. */
export interface PitStop {
  id: string;
  sectionId: string;
  name: string;
  order: number;
}

export interface Employee {
  id: string;
  pisNo: string; // employee number in the city's Personnel Information System (FR 5.1)
  name: string;
  position: string;
  sectionId: string;
  pitStopId: string | null;
  supervisorId: string | null; // the rater: line leader, slaughter master, or office head
  role: Role;
  active: boolean;
  source: 'PIS import' | 'Encoded';
}

export interface Account {
  username: string;
  employeeId: string;
  role: Role;
  active: boolean;
}

export interface Period {
  id: string;
  label: string; // e.g. "July to December 2026"
  start: string; // ISO date
  end: string;
  status: 'Open' | 'Closed';
}

export type OpcrCategory = 'core' | 'support' | 'admin';
export const CATEGORY_LABEL: Record<OpcrCategory, string> = {
  core: 'Core operations',
  support: 'Support functions',
  admin: 'Administration',
};

export interface OpcrProgram {
  id: string;
  periodId: string;
  category: OpcrCategory;
  name: string;
  successIndicator: string;
  // Rated directly by the office head against the office's targets and mandate (office head, 25 Nov 2026)
  actual?: string | null;
  rating?: QET | null;
  ratedAt?: string | null;
}

export type Dim = 'q' | 'e' | 't';
export const DIM_LABEL: Record<Dim, string> = { q: 'Quality', e: 'Efficiency', t: 'Timeliness' };
export type Score = 1 | 2 | 3 | 4 | 5;
export type QET = Partial<Record<Dim, Score>>;

/** Five-level descriptors for one dimension, index 0 = rating 5 ... index 4 = rating 1. */
export type Descriptors = [string, string, string, string, string];

/** An IPCR output with its success indicators: the target committed for the period (FR 1.1). */
export interface Target {
  id: string;
  periodId: string;
  employeeId: string;
  pitStopId: string | null;
  output: string; // major final output
  unit: string | null; // counted unit for daily logging, e.g. "heads"; null if not counted daily
  quantity: number | null; // period target that earns a rating of 3 (Satisfactory)
  /** Minimum quantities for ratings 5,4,3,2; below the last is 1. Only when unit is set. */
  quantityLevels: [number, number, number, number] | null;
  dims: Dim[]; // dimensions that apply to this output
  descriptors: Partial<Record<Dim, Descriptors>>;
  opcrProgramId: string | null; // link to the OPCR program it supports (FR 3.3)
  from: string; // assignment start (a change of station ends one target and starts another)
  to: string | null;
  confirmedAt: string | null; // employee confirmed the target (FR 1.1, added)
}

export type LogStatus = 'Logged' | 'Confirmed' | 'Corrected';

/** Daily output entry (FR 1.2), confirmed or corrected by the line leader (FR 1.3). */
export interface OutputLog {
  id: string;
  employeeId: string;
  targetId: string;
  date: string;
  quantity: number;
  delayNote: string | null; // delay not caused by the worker (FR 1.2, added)
  status: LogStatus;
  confirmedBy: string | null;
  confirmedAt: string | null;
  originalQuantity: number | null; // kept when corrected
  correctionReason: string | null;
  createdAt: string;
}

export type IpcrStatus = 'Draft' | 'For review' | 'Reviewed' | 'For approval' | 'Returned' | 'Approved';

export interface IpcrLine {
  targetId: string;
  actual: string; // accomplishment, prefilled from confirmed output
  self: QET; // employee self-rating, never overwritten (FR 2.1)
  supervisor: QET | null; // rater's rating (FR 2.2)
  reason: string | null; // recorded reason when the rater differs from the self-rating
}

export interface IpcrEvent {
  at: string;
  by: string; // employee id
  action: string;
  remarks: string | null;
}

export interface Ipcr {
  id: string;
  employeeId: string;
  periodId: string;
  status: IpcrStatus;
  lines: IpcrLine[];
  employeeRemarks: string | null;
  raterRemarks: string | null;
  approverRemarks: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  approvedAt: string | null;
  hrmoSubmittedAt?: string | null; // printed copy submitted to the City HRMO (C5)
  history: IpcrEvent[];
}

export interface AuditEntry {
  id: string;
  at: string;
  actorId: string;
  action: string;
  entity: string;
  detail: string;
}

export interface RatingBand {
  score: Score;
  label: string;
  min: number; // inclusive lower bound of the average
}

export interface Settings {
  currentPeriodId: string;
  bands: RatingBand[];
  opcrWeights: Record<OpcrCategory, number>;
  hrmoDeadlineDays: number;
}

/** The worker's own 1-5 rating of one shift, given at the end of the shift (Quality, Efficiency, Timeliness). */
export interface ShiftRating {
  id: string;
  employeeId: string;
  targetId: string;
  date: string; // the night of the shift
  rating: QET;
  at: string;
}

export interface DB {
  version: number;
  sections: Section[];
  pitStops: PitStop[];
  employees: Employee[];
  accounts: Account[];
  periods: Period[];
  programs: OpcrProgram[];
  targets: Target[];
  logs: OutputLog[];
  shiftRatings: ShiftRating[];
  ipcrs: Ipcr[];
  audit: AuditEntry[];
  settings: Settings;
}
