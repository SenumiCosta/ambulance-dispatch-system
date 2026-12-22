import { useCallback, useEffect, useState } from 'react';
import api, { asRole } from '../services/api';
import './AdminHospitals.css';

const ETU_STATUSES = ['Normal', 'Busy', 'Critical'];

const emptyForm = {
  name: '',
  lat: '',
  lng: '',
  address: '',
  emergencyHotline: '',
  capabilities: '', // typed as "Trauma, Cardiac", converted to an array on save
  etuLoadStatus: 'Normal',
};

export default function AdminHospitals() {
  const [hospitals, setHospitals] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');

  // Used after create / update / delete to refresh the table
  const load = useCallback(async () => {
    try {
      const res = await api.get('/api/hospitals');
      setHospitals(res.data);
    } catch {
      setError('Could not load hospitals');
    }
  }, []);

  // Initial load (setState happens inside promise callbacks, not directly in the effect)
  useEffect(() => {
    let cancelled = false;
    api
      .get('/api/hospitals')
      .then((res) => {
        if (!cancelled) setHospitals(res.data);
      })
      .catch(() => {
        if (!cancelled) setError('Could not load hospitals');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const setField = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');

    // Convert the form (all strings) into the shape the API expects
    const payload = {
      name: form.name,
      location: { lat: Number(form.lat), lng: Number(form.lng), address: form.address },
      emergencyHotline: form.emergencyHotline,
      capabilities: form.capabilities
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean),
      etuLoadStatus: form.etuLoadStatus,
    };

    try {
      if (editingId) {
        await api.put(`/api/hospitals/${editingId}`, payload, asRole('admin'));
      } else {
        await api.post('/api/hospitals', payload, asRole('admin'));
      }
      setForm(emptyForm);
      setEditingId(null);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Save failed');
    }
  };

  const startEdit = (h) => {
    setEditingId(h._id);
    setForm({
      name: h.name,
      lat: String(h.location?.lat ?? ''),
      lng: String(h.location?.lng ?? ''),
      address: h.location?.address || '',
      emergencyHotline: h.emergencyHotline || '',
      capabilities: (h.capabilities || []).join(', '),
      etuLoadStatus: h.etuLoadStatus,
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setForm(emptyForm);
  };

  const remove = async (id) => {
    if (!window.confirm('Delete this hospital?')) return;
    try {
      await api.delete(`/api/hospitals/${id}`, asRole('admin'));
      load();
    } catch {
      setError('Delete failed');
    }
  };

  return (
    <div className="hosp-page">
      <h2 className="hosp-title">Admin: Hospitals</h2>
      {error && <p className="hosp-error">{error}</p>}

      <form onSubmit={submit} className="hosp-form">
        <h3>{editingId ? 'Edit hospital' : 'Add hospital'}</h3>
        <div className="hosp-grid">
          <label className="hosp-field">
            Name
            <input value={form.name} onChange={setField('name')} required />
          </label>
          <label className="hosp-field">
            Address
            <input value={form.address} onChange={setField('address')} />
          </label>
          <label className="hosp-field">
            Latitude
            <input
              type="number"
              step="any"
              min="-90"
              max="90"
              value={form.lat}
              onChange={setField('lat')}
              required
            />
          </label>
          <label className="hosp-field">
            Longitude
            <input
              type="number"
              step="any"
              min="-180"
              max="180"
              value={form.lng}
              onChange={setField('lng')}
              required
            />
          </label>
          <label className="hosp-field">
            Emergency hotline
            <input value={form.emergencyHotline} onChange={setField('emergencyHotline')} />
          </label>
          <label className="hosp-field">
            Capabilities (comma separated)
            <input
              placeholder="General ETU, Trauma, Cardiac"
              value={form.capabilities}
              onChange={setField('capabilities')}
            />
          </label>
          <label className="hosp-field">
            ETU load status
            <select value={form.etuLoadStatus} onChange={setField('etuLoadStatus')}>
              {ETU_STATUSES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="hosp-actions">
          <button type="submit" className="hosp-btn">
            {editingId ? 'Update' : 'Create'}
          </button>
          {editingId && (
            <button type="button" className="hosp-btn hosp-btn--ghost" onClick={cancelEdit}>
              Cancel
            </button>
          )}
        </div>
      </form>

      <div className="hosp-table-wrap">
        <table className="hosp-table">
          <thead>
            <tr>
              <th>Hospital</th>
              <th>Hotline</th>
              <th>Capabilities</th>
              <th>ETU status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {hospitals.map((h) => (
              <tr key={h._id}>
                <td>
                  <strong>{h.name}</strong>
                  <br />
                  <small>{h.location?.address || '-'}</small>
                </td>
                <td>{h.emergencyHotline || '-'}</td>
                <td>
                  {(h.capabilities || []).length === 0
                    ? '-'
                    : h.capabilities.map((c) => (
                        <span key={c} className="hosp-chip">
                          {c}
                        </span>
                      ))}
                </td>
                <td>
                  <span className={`hosp-badge hosp-badge--${h.etuLoadStatus.toLowerCase()}`}>
                    {h.etuLoadStatus}
                  </span>
                </td>
                <td>
                  <button className="hosp-btn hosp-btn--ghost" onClick={() => startEdit(h)}>
                    Edit
                  </button>{' '}
                  <button className="hosp-btn hosp-btn--danger" onClick={() => remove(h._id)}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {hospitals.length === 0 && (
              <tr>
                <td colSpan="5" className="hosp-empty">
                  No hospitals yet
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}