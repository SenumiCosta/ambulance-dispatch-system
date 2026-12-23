import { Routes, Route, useLocation } from 'react-router-dom';
import CallerPage from './pages/CallerPage';
import TrackPage from './pages/TrackPage';
import CrewDashboard from './pages/CrewDashboard';
import AdminFleet from './pages/AdminFleet';
import DispatcherPage from './pages/DispatcherPage';
feat/hospital-portal
import HospitalPortal from './pages/HospitalPortal';

import AdminHospitals from './pages/AdminHospitals';
import StaffNav from './components/StaffNav';
 dev

// Public pages for callers. They have their own header, so the staff links stay off them.
const isCallerPage = (path) => path === '/' || path === '/track' || path.startsWith('/track/');

export default function App() {
  const { pathname } = useLocation();
  return (
    <>
      {!isCallerPage(pathname) && <StaffNav />}
      <Routes>
        <Route path="/" element={<CallerPage />} />
        <Route path="/track" element={<TrackPage />} />
        <Route path="/track/:trackingCode" element={<TrackPage />} />
        <Route path="/dispatcher" element={<DispatcherPage />} />
        <Route path="/crew" element={<CrewDashboard />} />
        <Route path="/admin/fleet" element={<AdminFleet />} />
 feat/hospital-portal
        <Route path="/hospital" element={<HospitalPortal />} />

        <Route path="/admin/hospitals" element={<AdminHospitals />} />
 dev
      </Routes>
    </>
  );
}
