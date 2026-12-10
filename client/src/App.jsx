import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import LiveMap from './components/LiveMap';

function PlaceholderPage({ title, subtitle }) {
  return (
    <div style={{ padding: '20px', fontFamily: 'sans-serif' }}>
      <h2>{title}</h2>
      <p>{subtitle}</p>
      <LiveMap />
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <nav style={{ display: 'flex', gap: '16px', padding: '12px 20px', background: '#1e293b', color: '#fff' }}>
        <Link to="/" style={{ color: '#fff' }}>Caller (Emergency)</Link>
        <Link to="/login" style={{ color: '#fff' }}>Staff Login</Link>
        <Link to="/dispatcher" style={{ color: '#fff' }}>Dispatcher</Link>
        <Link to="/crew" style={{ color: '#fff' }}>Ambulance Crew</Link>
        <Link to="/hospital" style={{ color: '#fff' }}>Hospital ETU</Link>
        <Link to="/admin" style={{ color: '#fff' }}>Admin</Link>
      </nav>

      <Routes>
        <Route path="/" element={<PlaceholderPage title="Emergency Request & Live Tracker" subtitle="Member 1 (Incidents + Caller UI)" />} />
        <Route path="/login" element={<PlaceholderPage title="Staff Login" subtitle="Member 3 (Staff-Only Auth & RBAC)" />} />
        <Route path="/dispatcher" element={<PlaceholderPage title="Dispatcher Control Room" subtitle="Member 6 (Dispatch Logs + Control Room)" />} />
        <Route path="/crew" element={<PlaceholderPage title="Ambulance Crew Dashboard" subtitle="Member 2 (Ambulances) & Member 5 (Patient Vitals)" />} />
        <Route path="/hospital" element={<PlaceholderPage title="Hospital Staff Portal (ETU)" subtitle="Member 4 (Hospitals) & Member 5 (Handover Vitals)" />} />
        <Route path="/admin" element={<PlaceholderPage title="Admin Dashboard" subtitle="Fleet, Crew & Hospital Management" />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;