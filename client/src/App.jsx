import { Routes, Route, Link } from 'react-router-dom';
import CrewDashboard from './pages/CrewDashboard';
import AdminFleet from './pages/AdminFleet';
import DispatcherPage from './pages/DispatcherPage';
import AdminHospitals from './pages/AdminHospitals';
import StaffNav from './components/StaffNav';

export default function App() {
  return (
    <>
      <StaffNav />
      <Routes>
        <Route path="/dispatcher" element={<DispatcherPage />} />
        <Route path="/crew" element={<CrewDashboard />} />
        <Route path="/admin/fleet" element={<AdminFleet />} />
        <Route path="/admin/hospitals" element={<AdminHospitals />} />
      </Routes>
    </>
  );
}