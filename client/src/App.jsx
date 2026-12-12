import { Routes, Route, Link } from 'react-router-dom';
import CrewDashboard from './pages/CrewDashboard';
import AdminFleet from './pages/AdminFleet';

export default function App() {
  return (
    <>
      <nav style={{ padding: 8, background: '#f3f4f6' }}>
        <Link to="/crew">Crew</Link> | <Link to="/admin/fleet">Admin Fleet</Link>
        {/* Other members add their routes/links here */}
      </nav>
      <Routes>
        <Route path="/crew" element={<CrewDashboard />} />
        <Route path="/admin/fleet" element={<AdminFleet />} />
        {/* TODO: other members' routes */}
      </Routes>
    </>
  );
}