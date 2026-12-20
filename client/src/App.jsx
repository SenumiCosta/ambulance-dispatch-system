import { Routes, Route, Link } from 'react-router-dom';
import CrewDashboard from './pages/CrewDashboard';
import AdminFleet from './pages/AdminFleet';
import DispatcherPage from './pages/DispatcherPage';

export default function App() {
  return (
    <>
      <nav style={{ padding: 8, background: '#f3f4f6' }}>
        <Link to="/dispatcher">Dispatcher</Link> | <Link to="/crew">Crew</Link> |{' '}
        <Link to="/admin/fleet">Admin Fleet</Link>
      </nav>
      <Routes>
        <Route path="/dispatcher" element={<DispatcherPage />} />
        <Route path="/crew" element={<CrewDashboard />} />
        <Route path="/admin/fleet" element={<AdminFleet />} />
      </Routes>
    </>
  );
}