import { Link, Navigate, useLocation } from 'react-router-dom';
import useAuth from './useAuth';
import { ROLE_HOME } from './authContext';
import { ROLE_META } from './roles';
import Icon from '../components/Icon';

// Client-side guard for staff pages. The server still enforces every rule;
// this only stops users seeing pages they cannot use.
//   <ProtectedRoute roles={['admin']}><AdminCrew /></ProtectedRoute>
export default function ProtectedRoute({ roles = [], children }) {
  const { user, loggedOut } = useAuth();
  const location = useLocation();

  if (!user) {
    // Remember the page (and who may open it) so login can return there,
    // but not after a manual logout - the next person should start fresh.
    const state = loggedOut ? undefined : { from: location.pathname, roles };
    return <Navigate to="/login" replace state={state} />;
  }

  if (roles.length && !roles.includes(user.role)) {
    return (
      <div className="status-page">
        <div className="panel status-card">
          <div className="icon-tile tone-red">
            <Icon name="lock" size={26} />
          </div>
          <span className="chip tone-red">Access restricted</span>
          <h2 style={{ marginTop: 12 }}>You cannot open this page</h2>
          <p>
            Your role (<b>{ROLE_META[user.role]?.label || user.role}</b>) does not have access
            here. Ask an administrator if you need it.
          </p>
          <Link to={ROLE_HOME[user.role] || '/'} className="btn btn-primary">
            Go to my dashboard
          </Link>
        </div>
      </div>
    );
  }

  return children;
}
