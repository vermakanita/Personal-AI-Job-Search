import { Routes, Route } from 'react-router-dom';
import DashboardLayout from './components/layout/DashboardLayout';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import DiscoveryPage from './pages/discovery/DiscoveryPage';
import QuickApplyPage from './pages/quickApply/QuickApplyPage';
import JobList from './pages/jobs/JobList';
import JobDetail from './pages/jobs/JobDetail';
import CompanyList from './pages/companies/CompanyList';
import CompanyDetail from './pages/companies/CompanyDetail';
import RecruiterList from './pages/recruiters/RecruiterList';
import RecruiterDetail from './pages/recruiters/RecruiterDetail';
import ApplicationList from './pages/applications/ApplicationList';
import ApplicationDetail from './pages/applications/ApplicationDetail';
import InterviewList from './pages/interviews/InterviewList';
import InterviewDetail from './pages/interviews/InterviewDetail';
import RemindersPage from './pages/reminders/RemindersPage';
import ResumesPage from './pages/resumes/ResumesPage';
import EmailCenterPage from './pages/emails/EmailCenterPage';
import SettingsPage from './pages/settings/SettingsPage';
import NotFound from './pages/NotFound';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="discovery" element={<DiscoveryPage />} />
        <Route path="quick-apply" element={<QuickApplyPage />} />
        <Route path="jobs" element={<JobList />} />
        <Route path="jobs/:id" element={<JobDetail />} />
        <Route path="companies" element={<CompanyList />} />
        <Route path="companies/:id" element={<CompanyDetail />} />
        <Route path="recruiters" element={<RecruiterList />} />
        <Route path="recruiters/:id" element={<RecruiterDetail />} />
        <Route path="applications" element={<ApplicationList />} />
        <Route path="applications/:id" element={<ApplicationDetail />} />
        <Route path="emails" element={<EmailCenterPage />} />
        <Route path="interviews" element={<InterviewList />} />
        <Route path="interviews/:id" element={<InterviewDetail />} />
        <Route path="reminders" element={<RemindersPage />} />
        <Route path="resumes" element={<ResumesPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
