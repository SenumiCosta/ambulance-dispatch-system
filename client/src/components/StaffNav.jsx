import { NavLink, useNavigate } from 'react-router-dom';
import useAuth from '../auth/useAuth';
import { ROLE_HOME } from '../auth/authContext';
import { NAV_LINKS, ROLE_META, initials } from '../auth/roles';
import useSocketStatus from '../services/useSocketStatus';
import Brand from './Brand';
import Icon from './Icon';
import './StaffNav.css';

export default function StaffNav() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const live = useSocketStatus();

  const links = user ? NAV_LINKS.filter((l) => l.roles.includes(user.role)) : NAV_LINKS;
  const meta = user ? ROLE_META[user.role] : null;

  // Go straight to /login so the next person is not sent to the previous user's page
  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <header className="staffnav">
      <Brand to={user ? ROLE_HOME[user.role] : '/'} />

      <nav className="staffnav-links" aria-label="Staff pages">
        {links.map((l) => (
          <NavLink key={l.to} to={l.to}>
            <Icon name={l.icon} size={15} />
            {l.label}
          </NavLink>
        ))}
      </nav>

      <div className="staffnav-right">
        <span
          className={`status-pill ${live ? '' : 'offline'}`}
          title={live ? 'Real-time link to the server is open' : 'Real-time link is down'}
        >
          {live ? <span className="live-dot" /> : <Icon name="alert" size={12} />}
          {live ? 'Live sync' : 'Offline'}
        </span>

        {user ? (
          <>
            <span className="staffnav-divider" />
            <div className="staffnav-user">
              <b>{user.fullName}</b>
              <span>{meta?.title}</span>
            </div>
            <span className={`avatar avatar-sm ${meta?.tone}`} aria-hidden="true">
              {initials(user.fullName)}
            </span>
            <button
              type="button"
              className="icon-btn boxed"
              onClick={handleLogout}
              aria-label="Log out"
              title="Log out"
            >
              <Icon name="logout" size={16} />
            </button>
          </>
        ) : (
          <NavLink to="/login" className="btn btn-primary btn-sm staffnav-login">
            <Icon name="lock" size={14} /> Staff login
          </NavLink>
        )}
      </div>
    </header>
  );
}
