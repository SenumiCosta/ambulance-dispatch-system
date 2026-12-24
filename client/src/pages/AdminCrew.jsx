import { useCallback, useEffect, useMemo, useState } from 'react';
import api, { asRole } from '../services/api';
import useAuth from '../auth/useAuth';
import { ROLE_META, STAFF_ROLES_BY_ROLE, initials } from '../auth/roles';
import Icon from '../components/Icon';

const ROLES = Object.keys(ROLE_META);
const JOB_TITLE_LABEL = { HospitalStaff: 'Hospital Staff' };

const emptyForm = {
  fullName: '',
  email: '',
  password: '',
  role: 'crew',
  staffRole: 'Paramedic',
  shiftStatus: 'Off Duty',
  assignedAmbulance: '',
  assignedHospital: '',
};

// A populated ref arrives as an object, an unpopulated one as an id string
const refId = (ref) => (ref && typeof ref === 'object' ? ref._id : ref || '');
const errorText = (err, fallback) => err.response?.data?.message || fallback;

/* ---------- Small presentational pieces ---------- */

function StatCard({ icon, iconClass, value, valueClass = '', label, sub, subClass = '' }) {
  return (
    <div className="panel stat">
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        <Icon name={icon} size={18} className={iconClass} />
      </div>
      <div className={`stat-value ${valueClass}`}>{value}</div>
      <div className={`stat-sub ${subClass}`}>{sub}</div>
    </div>
  );
}

function RoleBadge({ role }) {
  const meta = ROLE_META[role];
  return (
    <span className={`chip ${meta?.tone || ''}`}>
      <Icon name={meta?.icon || 'users'} size={12} />
      {meta?.label || role}
    </span>
  );
}

function ShiftSwitch({ member, disabled, onToggle }) {
  const on = member.shiftStatus === 'On Duty';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={`${member.fullName} shift: ${member.shiftStatus}`}
      className="switch"
      disabled={disabled}
      onClick={() => onToggle(member)}
    >
      <span className="track" />
      {on ? 'On duty' : 'Off duty'}
    </button>
  );
}

function SkeletonRows() {
  return Array.from({ length: 4 }, (_, i) => (
    <tr key={i}>
      {[180, 110, 90, 130, 60].map((w, j) => (
        <td key={j}>
          <div className="skeleton" style={{ width: w }} />
        </td>
      ))}
    </tr>
  ));
}

/* ---------- Register / edit drawer ---------- */

function StaffDrawer({ editing, initial, ambulances, hospitals, onClose, onSave }) {
  const [form, setForm] = useState(initial);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Close with Escape
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });
  const pickRole = (role) => setForm({ ...form, role, staffRole: STAFF_ROLES_BY_ROLE[role][0] });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await onSave(form);
    } catch (err) {
      setError(errorText(err, 'Save failed'));
      setSaving(false);
    }
  };

  return (
    <>
      <div className="backdrop" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
        <form onSubmit={submit} style={{ display: 'contents' }}>
          <div className="drawer-header">
            <span className="icon-tile tone-red">
              <Icon name={editing ? 'edit' : 'plus'} size={20} />
            </span>
            <div style={{ flex: 1 }}>
              <h2 id="drawer-title">{editing ? 'Edit staff account' : 'Register staff account'}</h2>
              <p>
                {editing
                  ? 'Update details, role, shift or assignment.'
                  : 'Only admins can create accounts. Share the password securely.'}
              </p>
            </div>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              <Icon name="x" />
            </button>
          </div>

          <div className="drawer-body">
            {error && (
              <div role="alert" className="alert alert-error">
                <Icon name="alert" size={18} />
                <span>{error}</span>
              </div>
            )}

            <p className="section-title">Account</p>
            <div className="form-grid">
              <div className="field span-2">
                <label htmlFor="f-name">Full name</label>
                <input
                  id="f-name"
                  className="input"
                  placeholder="e.g. Kamal Perera"
                  value={form.fullName}
                  onChange={set('fullName')}
                  required
                />
              </div>
              <div className="field span-2">
                <label htmlFor="f-email">Work email</label>
                <input
                  id="f-email"
                  className="input"
                  type="email"
                  placeholder="name@hospital.gov.lk"
                  value={form.email}
                  onChange={set('email')}
                  required
                />
              </div>
              <div className="field span-2">
                <label htmlFor="f-password">{editing ? 'New password' : 'Password'}</label>
                <div className="input-wrap">
                  <input
                    id="f-password"
                    className="input"
                    type={showPassword ? 'text' : 'password'}
                    placeholder={editing ? 'Leave blank to keep current' : 'At least 8 characters'}
                    minLength={8}
                    autoComplete="new-password"
                    value={form.password}
                    onChange={set('password')}
                    required={!editing}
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
            </div>

            <p className="section-title">Role</p>
            <div className="choice-grid" role="radiogroup" aria-label="Role">
              {ROLES.map((role) => (
                <button
                  type="button"
                  key={role}
                  role="radio"
                  aria-checked={form.role === role}
                  className={`choice ${form.role === role ? 'selected' : ''}`}
                  onClick={() => pickRole(role)}
                >
                  <span className={`icon-tile ${ROLE_META[role].tone}`} style={{ width: 34, height: 34 }}>
                    <Icon name={ROLE_META[role].icon} size={17} />
                  </span>
                  <span>
                    <b>{ROLE_META[role].label}</b>
                    <span>{ROLE_META[role].description}</span>
                  </span>
                </button>
              ))}
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="f-title">Job title</label>
                <select id="f-title" className="select" value={form.staffRole} onChange={set('staffRole')}>
                  {STAFF_ROLES_BY_ROLE[form.role].map((s) => (
                    <option key={s} value={s}>
                      {JOB_TITLE_LABEL[s] || s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <span className="field-label">Shift</span>
                <div className="segmented" role="radiogroup" aria-label="Shift">
                  {['On Duty', 'Off Duty'].map((s) => (
                    <button
                      type="button"
                      key={s}
                      role="radio"
                      aria-checked={form.shiftStatus === s}
                      className={form.shiftStatus === s ? 'active' : ''}
                      onClick={() => setForm({ ...form, shiftStatus: s })}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              {form.role === 'crew' && (
                <div className="field span-2">
                  <label htmlFor="f-ambulance">Assigned ambulance</label>
                  <select
                    id="f-ambulance"
                    className="select"
                    value={form.assignedAmbulance}
                    onChange={set('assignedAmbulance')}
                  >
                    <option value="">Not assigned</option>
                    {ambulances.map((a) => (
                      <option key={a._id} value={a._id}>
                        {a.vehicleNumber} · {a.status}
                      </option>
                    ))}
                  </select>
                  {ambulances.length === 0 && (
                    <span className="hint">No ambulances yet. Add one under Fleet first.</span>
                  )}
                </div>
              )}

              {form.role === 'hospital' && (
                <div className="field span-2">
                  <label htmlFor="f-hospital">Hospital</label>
                  <select
                    id="f-hospital"
                    className="select"
                    value={form.assignedHospital}
                    onChange={set('assignedHospital')}
                  >
                    <option value="">Not assigned</option>
                    {hospitals.map((h) => (
                      <option key={h._id} value={h._id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          <div className="drawer-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? <span className="spinner" /> : <Icon name="check" size={16} />}
              {editing ? 'Save changes' : 'Create account'}
            </button>
          </div>
        </form>
      </aside>
    </>
  );
}

/* ---------- Delete confirmation ---------- */

function ConfirmDelete({ member, onCancel, onConfirm }) {
  const [busy, setBusy] = useState(false);
  return (
    <>
      <div className="backdrop" onClick={onCancel} />
      <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
        <span className="icon-tile tone-red">
          <Icon name="trash" size={20} />
        </span>
        <h3 id="confirm-title">Delete {member.fullName}?</h3>
        <p>
          {member.email} will lose access immediately, including any open sessions. This cannot be
          undone.
        </p>
        <div className="modal-actions">
          <button className="btn btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button
            className="btn btn-danger"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await onConfirm(member);
            }}
          >
            Delete account
          </button>
        </div>
      </div>
    </>
  );
}

/* ---------- Page ---------- */

export default function AdminCrew() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [ambulances, setAmbulances] = useState([]);
  const [hospitals, setHospitals] = useState([]);
  const [query, setQuery] = useState('');
  const [roleTab, setRoleTab] = useState('all');
  const [shiftFilter, setShiftFilter] = useState('');
  const [drawer, setDrawer] = useState(null); // { editingId, initial } | null
  const [toDelete, setToDelete] = useState(null);
  const [toast, setToast] = useState(null);

  const notify = (text, type = 'success') => setToast({ text, type, id: Date.now() });

  // Hide the toast after a few seconds
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const reload = useCallback(async () => {
    try {
      setStaff((await api.get('/api/crew')).data);
    } catch (err) {
      setToast({ text: errorText(err, 'Could not load staff'), type: 'error', id: Date.now() });
    }
  }, []);

  // Initial load: staff, plus ambulances & hospitals for the assignment dropdowns
  useEffect(() => {
    let cancelled = false;
    api
      .get('/api/crew')
      .then((res) => !cancelled && setStaff(res.data))
      .catch(
        (err) =>
          !cancelled &&
          setToast({ text: errorText(err, 'Could not load staff'), type: 'error', id: Date.now() })
      )
      .finally(() => !cancelled && setLoading(false));
    // Ambulances still use the temporary mock role header
    api
      .get('/api/ambulances', asRole(user?.role))
      .then((res) => !cancelled && setAmbulances(res.data))
      .catch(() => {});
    api
      .get('/api/hospitals')
      .then((res) => !cancelled && setHospitals(res.data))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user?.role]);

  /* ----- derived data ----- */

  const countsByRole = useMemo(
    () =>
      staff.reduce(
        (acc, m) => ({ ...acc, [m.role]: (acc[m.role] || 0) + 1 }),
        { all: staff.length }
      ),
    [staff]
  );

  const stats = useMemo(() => {
    const crew = staff.filter((m) => m.role === 'crew');
    const crewOnDuty = crew.filter((m) => m.shiftStatus === 'On Duty');
    return {
      total: staff.length,
      onDuty: staff.filter((m) => m.shiftStatus === 'On Duty').length,
      crewOnDuty: crewOnDuty.length,
      crewTotal: crew.length,
      unitsCrewed: new Set(crewOnDuty.map((m) => refId(m.assignedAmbulance)).filter(Boolean)).size,
      unassigned: crew.filter((m) => !refId(m.assignedAmbulance)).length,
    };
  }, [staff]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return staff.filter(
      (m) =>
        (roleTab === 'all' || m.role === roleTab) &&
        (!shiftFilter || m.shiftStatus === shiftFilter) &&
        (!q || m.fullName.toLowerCase().includes(q) || m.email.toLowerCase().includes(q))
    );
  }, [staff, query, roleTab, shiftFilter]);

  /* ----- actions ----- */

  const canManage = (m) => isAdmin || m.role === 'crew'; // dispatchers manage crew only

  const openCreate = () => setDrawer({ editingId: null, initial: emptyForm });

  const openEdit = (m) =>
    setDrawer({
      editingId: m._id,
      initial: {
        fullName: m.fullName,
        email: m.email,
        password: '',
        role: m.role,
        staffRole: m.staffRole || STAFF_ROLES_BY_ROLE[m.role][0],
        shiftStatus: m.shiftStatus || 'Off Duty',
        assignedAmbulance: refId(m.assignedAmbulance),
        assignedHospital: refId(m.assignedHospital),
      },
    });

  const closeDrawer = useCallback(() => setDrawer(null), []);

  // Errors are thrown back to the drawer so it can show them next to the form
  const saveStaff = async (form) => {
    const body = { ...form };
    if (drawer.editingId) {
      if (!body.password) delete body.password; // blank = keep current password
      await api.put(`/api/crew/${drawer.editingId}`, body);
      notify(`Saved changes for ${form.fullName}`);
    } else {
      await api.post('/api/crew/register', body);
      notify(`Created account for ${form.email}`);
    }
    setDrawer(null);
    reload();
  };

  const toggleShift = async (m) => {
    const next = m.shiftStatus === 'On Duty' ? 'Off Duty' : 'On Duty';
    // Optimistic update so the switch responds instantly
    setStaff((list) => list.map((s) => (s._id === m._id ? { ...s, shiftStatus: next } : s)));
    try {
      await api.put(`/api/crew/${m._id}`, { shiftStatus: next });
      notify(`${m.fullName} is now ${next.toLowerCase()}`);
    } catch (err) {
      notify(errorText(err, 'Shift update failed'), 'error');
      reload();
    }
  };

  const assignAmbulance = async (m, ambulanceId) => {
    try {
      await api.put(`/api/crew/${m._id}`, { assignedAmbulance: ambulanceId || null });
      const vehicle = ambulances.find((a) => a._id === ambulanceId)?.vehicleNumber;
      notify(vehicle ? `${m.fullName} assigned to ${vehicle}` : `${m.fullName} unassigned`);
      reload();
    } catch (err) {
      notify(errorText(err, 'Assignment failed'), 'error');
    }
  };

  const deleteStaff = async (m) => {
    try {
      await api.delete(`/api/crew/${m._id}`);
      notify(`Deleted ${m.fullName}`);
      reload();
    } catch (err) {
      notify(errorText(err, 'Delete failed'), 'error');
    }
    setToDelete(null);
  };

  /* ----- render ----- */

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="eyebrow">
            <Icon name="users" size={13} /> {isAdmin ? 'Administration' : 'Control room'} · Staff
            roster
          </div>
          <h1>{isAdmin ? 'Staff & Shifts' : 'Crew Shifts'}</h1>
          <p>
            {isAdmin
              ? 'Provision staff accounts, manage shifts and assign crews to ambulances.'
              : 'See who is on duty and assign crew members to ambulances.'}
          </p>
        </div>
        {isAdmin && (
          <button className="btn btn-primary" onClick={openCreate}>
            <Icon name="plus" size={16} /> REGISTER STAFF
          </button>
        )}
      </div>

      <div className="stats">
        <StatCard
          icon="users"
          iconClass="text-blue"
          label="Total staff"
          value={stats.total}
          sub={`${countsByRole.dispatcher || 0} dispatchers · ${countsByRole.hospital || 0} hospital`}
        />
        <StatCard
          icon="pulse"
          iconClass="text-green"
          label="On duty now"
          value={stats.onDuty}
          valueClass="text-green"
          sub={`of ${stats.total} staff on shift`}
        />
        <StatCard
          icon="ambulance"
          iconClass="text-red"
          label="Crew on duty"
          value={`${stats.crewOnDuty}/${stats.crewTotal}`}
          sub={`${stats.unitsCrewed} ambulance${stats.unitsCrewed === 1 ? '' : 's'} crewed`}
        />
        <StatCard
          icon="alert"
          iconClass={stats.unassigned ? 'text-amber' : 'text-green'}
          label="Unassigned crew"
          value={stats.unassigned}
          valueClass={stats.unassigned ? 'text-amber' : ''}
          sub={stats.unassigned ? 'Need an ambulance' : 'All crews assigned'}
          subClass={stats.unassigned ? 'text-amber' : 'text-green'}
        />
      </div>

      <div className="section-head">
        <h2>{isAdmin ? 'Staff Directory' : 'Crew Roster'}</h2>
        <span className="live-tag">
          <span className="live-dot" /> Live roster
        </span>
      </div>

      <div className="panel">
        <div className="toolbar">
          <div className="input-wrap search">
            <Icon name="search" size={16} className="lead" />
            <input
              className="input has-lead"
              placeholder="Search name or email"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search staff"
            />
          </div>

          <div className="segmented" role="tablist" aria-label="Filter by role">
            {['all', ...ROLES].map((r) => (
              <button
                key={r}
                role="tab"
                aria-selected={roleTab === r}
                className={roleTab === r ? 'active' : ''}
                onClick={() => setRoleTab(r)}
              >
                {r === 'all' ? 'All' : ROLE_META[r].label.split(' ')[0]}
                <span className="count">{countsByRole[r] || 0}</span>
              </button>
            ))}
          </div>

          <select
            className="select select-sm"
            style={{ width: 'auto', marginLeft: 'auto' }}
            value={shiftFilter}
            onChange={(e) => setShiftFilter(e.target.value)}
            aria-label="Filter by shift"
          >
            <option value="">Any shift</option>
            <option value="On Duty">On duty</option>
            <option value="Off Duty">Off duty</option>
          </select>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Staff member</th>
                <th>Role</th>
                <th>Shift</th>
                <th>Assignment</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && <SkeletonRows />}

              {!loading &&
                visible.map((m) => {
                  const manageable = canManage(m);
                  const isMe = m._id === user?._id;
                  return (
                    <tr key={m._id} data-email={m.email}>
                      <td>
                        <div className="person">
                          <span className={`avatar ${ROLE_META[m.role]?.tone}`}>
                            {initials(m.fullName)}
                          </span>
                          <span>
                            <b>
                              {m.fullName} {isMe && <span className="muted">(you)</span>}
                            </b>
                            <span>{m.email}</span>
                          </span>
                        </div>
                      </td>
                      <td>
                        <RoleBadge role={m.role} />
                        <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                          {JOB_TITLE_LABEL[m.staffRole] || m.staffRole || '-'}
                        </div>
                      </td>
                      <td>
                        <ShiftSwitch member={m} disabled={!manageable} onToggle={toggleShift} />
                      </td>
                      <td>
                        {m.role === 'crew' && manageable ? (
                          <select
                            className="select select-sm"
                            style={{ width: 170 }}
                            value={refId(m.assignedAmbulance)}
                            onChange={(e) => assignAmbulance(m, e.target.value)}
                            aria-label={`Ambulance for ${m.fullName}`}
                          >
                            <option value="">Not assigned</option>
                            {ambulances.map((a) => (
                              <option key={a._id} value={a._id}>
                                {a.vehicleNumber}
                              </option>
                            ))}
                          </select>
                        ) : m.assignedHospital?.name ? (
                          <span className="chip tone-green">
                            <Icon name="hospital" size={12} /> {m.assignedHospital.name}
                          </span>
                        ) : (
                          <span className="muted">-</span>
                        )}
                      </td>
                      <td>
                        <div className="row-actions">
                          {isAdmin && (
                            <button
                              className="icon-btn"
                              onClick={() => openEdit(m)}
                              aria-label={`Edit ${m.fullName}`}
                              title="Edit"
                            >
                              <Icon name="edit" size={17} />
                            </button>
                          )}
                          {manageable && !isMe && (
                            <button
                              className="icon-btn danger"
                              onClick={() => setToDelete(m)}
                              aria-label={`Delete ${m.fullName}`}
                              title="Delete"
                            >
                              <Icon name="trash" size={17} />
                            </button>
                          )}
                          {!manageable && <span className="muted" style={{ fontSize: 12 }}>View only</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })}

              {!loading && visible.length === 0 && (
                <tr>
                  <td colSpan="5">
                    <div className="empty">
                      <span className="icon-tile tone-blue">
                        <Icon name="search" size={20} />
                      </span>
                      <b style={{ color: 'var(--ink)' }}>No staff found</b>
                      <span>
                        {staff.length ? 'Try a different search or filter.' : 'Register the first staff account.'}
                      </span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {drawer && (
        <StaffDrawer
          key={drawer.editingId || 'new'}
          editing={Boolean(drawer.editingId)}
          initial={drawer.initial}
          ambulances={ambulances}
          hospitals={hospitals}
          onClose={closeDrawer}
          onSave={saveStaff}
        />
      )}

      {toDelete && (
        <ConfirmDelete member={toDelete} onCancel={() => setToDelete(null)} onConfirm={deleteStaff} />
      )}

      {toast && (
        <div className={`toast ${toast.type}`} role="status" key={toast.id}>
          <span className="toast-icon">
            <Icon name={toast.type === 'error' ? 'x' : 'check'} size={14} strokeWidth={3} />
          </span>
          {toast.text}
        </div>
      )}
    </div>
  );
}
