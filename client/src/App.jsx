import { Routes, Route, useLocation } from 'react-router-dom';
import CallerPage from './pages/CallerPage';
import TrackPage from './pages/TrackPage';
import CrewDashboard from './pages/CrewDashboard';
import AdminFleet from './pages/AdminFleet';
import DispatcherPage from './pages/DispatcherPage';
import HospitalPortal from './pages/HospitalPortal';
import AdminHospitals from './pages/AdminHospitals';
import LoginPage from './pages/LoginPage';
import AdminCrew from './pages/AdminCrew';
import ProtectedRoute from './auth/ProtectedRoute';
import StaffNav from './components/StaffNav';

// Public caller pages and the login screen have their own header, so the staff nav stays off them.
const hasOwnHeader = (path) =>
  path === '/' || path === '/login' || path === '/track' || path.startsWith('/track/');

export default function App() {
  const { pathname } = useLocation();
  return (
    <>
      {!hasOwnHeader(pathname) && <StaffNav />}
      <Routes>
        <Route path="/" element={<CallerPage />} />
        <Route path="/track" element={<TrackPage />} />
        <Route path="/track/:trackingCode" element={<TrackPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dispatcher" element={<DispatcherPage />} />
        <Route path="/crew" element={<CrewDashboard />} />
        <Route path="/admin/fleet" element={<AdminFleet />} />
        <Route path="/hospital" element={<HospitalPortal />} />
        <Route path="/admin/hospitals" element={<AdminHospitals />} />
        <Route
          path="/admin/crew"
          element={
            <ProtectedRoute roles={['admin', 'dispatcher']}>
              <AdminCrew />
            </ProtectedRoute>
          }
        />
      </Routes>
    </>
  );
}
