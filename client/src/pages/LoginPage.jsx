import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import useAuth from '../auth/useAuth';
import { ROLE_HOME } from '../auth/authContext';
import { ROLE_META, initials } from '../auth/roles';
import useSocketStatus from '../services/useSocketStatus';
import Brand from '../components/Brand';
import Icon from '../components/Icon';

const FEATURES = [
  {
    icon: 'pin',
    tone: 'tone-blue',
    title: 'Live GPS tracking',
    text: 'Every ambulance on one map, updated second by second.',
  },
  {
    icon: 'bell',
    tone: 'tone-amber',
    title: 'Instant dispatch alerts',
    text: 'New emergencies reach the control room and crews in real time.',
  },
  {
    icon: 'hospital',
    tone: 'tone-green',
    title: 'Hospital pre-arrival sync',
    text: 'ETU teams see vitals and ETA before the patient arrives.',
  },
];

export default function LoginPage() {
  const { user, login, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const live = useSocketStatus();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const loggedIn = await login(email, password);
      // Go back to the page that sent us here if this role may open it,
      // otherwise to the role's home page
      const { from, roles = [] } = location.state || {};
      const canReturn = from && (roles.length === 0 || roles.includes(loggedIn.role));
      navigate(canReturn ? from : ROLE_HOME[loggedIn.role] || '/', { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed. Is the server running?');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth">
      <section className="auth-hero">
        <Brand to="/" />

        <div>
          <span className={`status-pill ${live ? '' : 'offline'}`}>
            {live ? <span className="live-dot" /> : <Icon name="alert" size={12} />}
            {live ? 'Control room online' : 'Server offline'}
          </span>
          <h1>
            Every second <em>counts.</em>
          </h1>
          <p className="lead-text">
            One live picture for the whole emergency: callers, the control room, ambulance crews
            and government hospital ETUs, synced in real time.
          </p>

          <div className="preview-stats" aria-hidden="true">
            <div className="panel">
              <div className="stat-label">Dispatch</div>
              <div className="stat-value text-green">&lt; 60s</div>
            </div>
            <div className="panel">
              <div className="stat-label">GPS refresh</div>
              <div className="stat-value text-blue">1s</div>
            </div>
            <div className="panel">
              <div className="stat-label">Pre-arrival</div>
              <div className="stat-value text-amber">LIVE</div>
            </div>
          </div>

          <ul className="feature-list">
            {FEATURES.map((f) => (
              <li key={f.title}>
                <span className={`icon-tile ${f.tone}`} style={{ width: 36, height: 36 }}>
                  <Icon name={f.icon} size={17} />
                </span>
                <span>
                  <b>{f.title}</b>
                  <span>{f.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="hotline">
          <Icon name="phone" size={18} />
          <span>
            Reporting an emergency? No account needed: <Link to="/">request an ambulance</Link>
          </span>
        </div>
      </section>

      <section className="auth-panel">
        <div className="panel auth-card">
          {user ? (
            <>
              <div className="person" style={{ marginBottom: 20 }}>
                <span className={`avatar ${ROLE_META[user.role]?.tone}`}>
                  {initials(user.fullName)}
                </span>
                <span>
                  <b>{user.fullName}</b>
                  <span>{ROLE_META[user.role]?.title}</span>
                </span>
              </div>
              <h2>You are signed in</h2>
              <p className="sub">Continue to your dashboard or sign out to switch account.</p>
              <div style={{ display: 'grid', gap: 10 }}>
                <Link to={ROLE_HOME[user.role] || '/'} className="btn btn-primary btn-block">
                  Go to my dashboard
                </Link>
                <button className="btn btn-secondary btn-block" onClick={logout}>
                  <Icon name="logout" size={16} /> Sign out
                </button>
              </div>
            </>
          ) : (
            <>
              <span className="eyebrow">
                <Icon name="shield" size={13} /> Authorised staff only
              </span>
              <h2>Staff sign in</h2>
              <p className="sub">Dispatchers, ambulance crews and hospital ETU staff.</p>

              <form onSubmit={submit}>
                {error && (
                  <div role="alert" className="alert alert-error">
                    <Icon name="alert" size={18} />
                    <span>{error}</span>
                  </div>
                )}

                <div className="field">
                  <label htmlFor="login-email">Work email</label>
                  <div className="input-wrap">
                    <Icon name="mail" size={17} className="lead" />
                    <input
                      id="login-email"
                      className="input has-lead"
                      type="email"
                      autoComplete="username"
                      placeholder="name@hospital.gov.lk"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      autoFocus
                    />
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="login-password">Password</label>
                  <div className="input-wrap">
                    <Icon name="lock" size={17} className="lead" />
                    <input
                      id="login-password"
                      className="input has-lead"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      style={{ paddingRight: 44 }}
                    />
                    <button
                      type="button"
                      className="icon-btn trail"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      <Icon name={showPassword ? 'eyeOff' : 'eye'} size={17} />
                    </button>
                  </div>
                </div>

                <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={submitting}>
                  {submitting ? <span className="spinner" /> : <Icon name="lock" size={16} />}
                  {submitting ? 'Signing in...' : 'Sign in'}
                </button>
              </form>

              <div className="auth-foot">
                <Icon name="shield" size={16} />
                <span>Accounts are issued by your system administrator. There is no public sign-up.</span>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
