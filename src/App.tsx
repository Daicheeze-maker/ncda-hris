import type { ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { SessionProvider, useSession } from './lib/session';
import { ToastProvider } from './components/ui';
import { Layout } from './components/Layout';
import { useDB } from './services/store';
import { directReports } from './services/api';
import type { Employee, DB } from './lib/types';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { LogOutput, MyOutput } from './pages/MyOutput';
import { SelfRate } from './pages/SelfRate';
import { MyTargets } from './pages/MyTargets';
import { MyIpcr } from './pages/MyIpcr';
import { IpcrView } from './pages/IpcrView';
import { TeamOverview, TeamOutput, TeamReviews } from './pages/Team';
import { Approvals, Targets, Opcr, Reports, AuditLog } from './pages/Office';
import { AdminEmployees, AdminAccounts, AdminStructure, AdminPeriods } from './pages/Admin';
import { Profile, Unauthorized, NotFound } from './pages/Misc';
import { PrintIpcrs } from './pages/PrintIpcrs';

type Rule = (me: Employee, db: DB) => boolean;
const hasTeam: Rule = (me, db) => directReports(db, me).length > 0;
const isRole = (...r: Employee['role'][]): Rule => (me) => r.includes(me.role);
const notHead: Rule = (me) => me.role !== 'office_head';

/** Hides pages a role may not use. The backend must enforce the same rules. */
function Guard({ rule, children }: { rule?: Rule; children: ReactNode }) {
  const { user } = useSession();
  const db = useDB();
  const loc = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  if (rule && !rule(user, db)) return <Unauthorized />;
  return <>{children}</>;
}

export function App() {
  return (
    <ToastProvider>
      <SessionProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<Guard><Layout /></Guard>}>
            <Route index element={<Dashboard />} />
            <Route path="profile" element={<Profile />} />
            <Route path="log" element={<Guard rule={notHead}><LogOutput /></Guard>} />
            <Route path="my/output" element={<Guard rule={notHead}><MyOutput /></Guard>} />
            <Route path="self-rate" element={<Guard rule={notHead}><SelfRate /></Guard>} />
            <Route path="my/targets" element={<Guard rule={notHead}><MyTargets /></Guard>} />
            <Route path="my/ipcr" element={<Guard rule={notHead}><MyIpcr /></Guard>} />
            <Route path="ipcr/:id" element={<IpcrView />} />
            <Route path="team" element={<Guard rule={hasTeam}><TeamOverview /></Guard>} />
            <Route path="team/output" element={<Guard rule={hasTeam}><TeamOutput /></Guard>} />
            <Route path="team/reviews" element={<Guard rule={hasTeam}><TeamReviews /></Guard>} />
            <Route path="approvals" element={<Guard rule={isRole('office_head')}><Approvals /></Guard>} />
            <Route path="targets" element={<Guard rule={(me, db) => me.role === 'office_head' || hasTeam(me, db)}><Targets /></Guard>} />
            <Route path="print/ipcrs" element={<Guard rule={(me) => me.role === 'office_head' || me.role === 'admin'}><PrintIpcrs /></Guard>} />
            <Route path="opcr" element={<Guard rule={isRole('office_head')}><Opcr /></Guard>} />
            <Route path="reports" element={<Guard rule={isRole('office_head')}><Reports /></Guard>} />
            <Route path="audit" element={<Guard rule={isRole('office_head')}><AuditLog scope="ratings" /></Guard>} />
            <Route path="admin/employees" element={<Guard rule={isRole('admin')}><AdminEmployees /></Guard>} />
            <Route path="admin/accounts" element={<Guard rule={isRole('admin')}><AdminAccounts /></Guard>} />
            <Route path="admin/structure" element={<Guard rule={isRole('admin')}><AdminStructure /></Guard>} />
            <Route path="admin/periods" element={<Guard rule={isRole('admin')}><AdminPeriods /></Guard>} />
            <Route path="admin/audit" element={<Guard rule={isRole('admin')}><AuditLog scope="all" /></Guard>} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </SessionProvider>
    </ToastProvider>
  );
}
