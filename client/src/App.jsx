import { Routes, Route, Link, useLocation } from 'react-router-dom';
import CallerPage from './pages/CallerPage';
import TrackPage from './pages/TrackPage';
import CrewDashboard from './pages/CrewDashboard';
import AdminFleet from './pages/AdminFleet';
import DispatcherPage from './pages/DispatcherPage';
import HospitalPortal from './pages/HospitalPortal';

// Public pages for callers. They have their own header, so the staff links stay off them.
const isCallerPage = (path) => path === '/' || path === '/track' || path.startsWith('/track/');

export default function App() {
  const { pathname } = useLocation();
  return (
    <>
      {!isCallerPage(pathname) && (
        <nav style={{ padding: 8, background: '#f3f4f6' }}>
          <Link to="/">Emergency</Link> | <Link to="/dispatcher">Dispatcher</Link> | <Link to="/crew">Crew</Link> |{' '}
          <Link to="/admin/fleet">Admin Fleet</Link>
        </nav>
      )}
      <Routes>
        <Route path="/" element={<CallerPage />} />
        <Route path="/track" element={<TrackPage />} />
        <Route path="/track/:trackingCode" element={<TrackPage />} />
        <Route path="/dispatcher" element={<DispatcherPage />} />
        <Route path="/crew" element={<CrewDashboard />} />
        <Route path="/admin/fleet" element={<AdminFleet />} />
        <Route path="/hospital" element={<HospitalPortal />} />
      </Routes>
    </>
  );
}
