import { useCallback, useEffect, useState } from 'react';
import api, { asRole } from '../services/api';

const STATUSES = ['Available', 'Dispatched', 'On Scene', 'Transporting', 'Maintenance'];
const emptyForm = { vehicleNumber: '', status: 'Available', medicalSupplies: [] };

export default function AdminFleet() {
  const [ambulances, setAmbulances] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');

  // Used after create / update / delete to refresh the table
  const load = useCallback(async () => {
    try {
      const res = await api.get('/api/ambulances', asRole('admin'));
      setAmbulances(res.data);
    } catch {
      setError('Could not load ambulances');
    }
  }, []);

  // Initial load (setState happens inside promise callbacks, not directly in the effect)
  useEffect(() => {
    let cancelled = false;
    api
      .get('/api/ambulances', asRole('admin'))
      .then((res) => {
        if (!cancelled) setAmbulances(res.data);
      })
      .catch(() => {
        if (!cancelled) setError('Could not load ambulances');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const updateSupply = (index, field, value) => {
    const supplies = form.medicalSupplies.map((s, i) =>
      i === index ? { ...s, [field]: field === 'quantity' ? Number(value) : value } : s
    );
    setForm({ ...form, medicalSupplies: supplies });
  };

  const addSupply = () =>
    setForm({
      ...form,
      medicalSupplies: [...form.medicalSupplies, { name: '', quantity: 1, unit: 'pcs' }],
    });

  const removeSupply = (index) =>
    setForm({ ...form, medicalSupplies: form.medicalSupplies.filter((_, i) => i !== index) });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (editingId) {
        await api.put(`/api/ambulances/${editingId}`, form, asRole('admin'));
      } else {
        await api.post('/api/ambulances', form, asRole('admin'));
      }
      setForm(emptyForm);
      setEditingId(null);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Save failed');
    }
  };

  const startEdit = (a) => {
    setEditingId(a._id);
    setForm({
      vehicleNumber: a.vehicleNumber,
      status: a.status,
      medicalSupplies: a.medicalSupplies || [],
    });
  };

  const remove = async (id) => {
    if (!window.confirm('Delete this ambulance?')) return;
    try {
      await api.delete(`/api/ambulances/${id}`, asRole('admin'));
      load();
    } catch {
      setError('Delete failed');
    }
  };

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto', padding: 16, fontFamily: 'sans-serif' }}>
      <h2>Admin: Ambulance Fleet</h2>
      {error && <p style={{ color: 'crimson' }}>{error}</p>}

      <form onSubmit={submit} style={{ border: '1px solid #ccc', padding: 12, marginBottom: 16 }}>
        <h3>{editingId ? 'Edit ambulance' : 'Add ambulance'}</h3>
        <input
          placeholder="Vehicle number (e.g. WP-NA-1990)"
          value={form.vehicleNumber}
          onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value })}
          required
        />{' '}
        <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
          {STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>

        <h4>Medical supplies</h4>
        {form.medicalSupplies.map((s, i) => (
          <div key={i} style={{ marginBottom: 4 }}>
            <input
              placeholder="Name"
              value={s.name}
              onChange={(e) => updateSupply(i, 'name', e.target.value)}
              required
            />{' '}
            <input
              type="number"
              min="0"
              style={{ width: 70 }}
              value={s.quantity}
              onChange={(e) => updateSupply(i, 'quantity', e.target.value)}
            />{' '}
            <input
              placeholder="Unit"
              style={{ width: 70 }}
              value={s.unit}
              onChange={(e) => updateSupply(i, 'unit', e.target.value)}
            />{' '}
            <button type="button" onClick={() => removeSupply(i)}>
              x
            </button>
          </div>
        ))}
        <button type="button" onClick={addSupply}>
          + Add supply
        </button>
        <div style={{ marginTop: 8 }}>
          <button type="submit">{editingId ? 'Update' : 'Create'}</button>{' '}
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setForm(emptyForm);
              }}
            >
              Cancel
            </button>
          )}
        </div>
      </form>

      <table border="1" cellPadding="6" style={{ borderCollapse: 'collapse', width: '100%' }}>
        <thead>
          <tr>
            <th>Vehicle</th>
            <th>Status</th>
            <th>Traffic</th>
            <th>Supplies</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {ambulances.map((a) => (
            <tr key={a._id}>
              <td>{a.vehicleNumber}</td>
              <td>{a.status}</td>
              <td>{a.isTrafficDelayed ? 'Delayed' : 'Clear'}</td>
              <td>
                {(a.medicalSupplies || []).map((s) => `${s.name} x${s.quantity}`).join(', ') || '-'}
              </td>
              <td>
                <button onClick={() => startEdit(a)}>Edit</button>{' '}
                <button onClick={() => remove(a._id)}>Delete</button>
              </td>
            </tr>
          ))}
          {ambulances.length === 0 && (
            <tr>
              <td colSpan="5">No ambulances yet</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}