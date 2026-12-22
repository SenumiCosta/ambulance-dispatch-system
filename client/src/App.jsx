import { Routes, Route, Link, useLocation } from 'react-router-dom';
import CallerPage from './pages/CallerPage';
import CrewDashboard from './pages/CrewDashboard';
import AdminFleet from './pages/AdminFleet';
import DispatcherPage from './pages/DispatcherPage';

// Public page for callers. It has its own header, so the staff links stay off it.
const isCallerPage = (path) => path === '/';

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
        <Route path="/dispatcher" element={<DispatcherPage />} />
        <Route path="/crew" element={<CrewDashboard />} />
        <Route path="/admin/fleet" element={<AdminFleet />} />
      </Routes>
    </>
  );
}
