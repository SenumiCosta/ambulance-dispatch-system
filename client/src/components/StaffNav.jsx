import { NavLink } from 'react-router-dom';
import './StaffNav.css';

const LINKS = [
  ['/dispatcher', 'Dispatcher'],
  ['/crew', 'Crew'],
  ['/admin/fleet', 'Fleet'],
  ['/admin/hospitals', 'Hospitals'],
];

export default function StaffNav() {
  return (
    <nav className="staffnav" aria-label="Staff pages">
      <NavLink to="/" className="staffnav-brand">
        <span aria-hidden="true">✱</span> SirenTap
      </NavLink>
      <div className="staffnav-links">
        {LINKS.map(([to, label]) => <NavLink key={to} to={to}>{label}</NavLink>)}
      </div>
    </nav>
  );
}
