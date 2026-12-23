import { useCallback, useEffect, useState } from 'react';
import api, { asRole } from '../services/api';
import './AdminHospitals.css';

const LOADS = ['Normal', 'Busy', 'Critical'];
const CAPS = ['Trauma', 'Cardiac', 'Stroke', 'Burns', 'Maternity', 'Paediatric', 'ICU'];
const EMPTY = { name: '', address: '', lat: '', lng: '', emergencyHotline: '', capabilities: [], etuLoadStatus: 'Normal' };

function Meter({ status }) {
  const level = LOADS.indexOf(status) + 1;
  return (
    <span className={`hosp-meter hosp-${status}`}>
      <span className="hosp-bars" aria-hidden="true">
        {[1, 2, 3].map((n) => <i key={n} className={n <= level ? 'on' : ''} />)}
      </span>
      {status}
    </span>
  );
}

export default function AdminHospitals() {
  const [hospitals, setHospitals] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [editId, setEditId] = useState(null);
  const [error, setError] = useState('');

  const fail = (err) => setError(err.response?.data?.message || 'Cannot reach the server. Is the backend running?');
  const load = useCallback(() => api.get('/api/hospitals').then((res) => setHospitals(res.data)).catch(fail), []);
  useEffect(() => { load(); }, [load]);

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const toggle = (cap) => setForm({
    ...form,
    capabilities: form.capabilities.includes(cap) ? form.capabilities.filter((c) => c !== cap) : [...form.capabilities, cap],
  });
  const reset = () => { setForm(EMPTY); setEditId(null); setError(''); };

  const edit = (h) => {
    setEditId(h._id);
    setError('');
    setForm({ ...EMPTY, ...h, ...h.location });
  };

  const save = async (e) => {
    e.preventDefault();
    const { name, address, lat, lng, emergencyHotline, capabilities, etuLoadStatus } = form;
    const body = { name, emergencyHotline, capabilities, etuLoadStatus, location: { address, lat: Number(lat), lng: Number(lng) } };
    try {
      if (editId) await api.put(`/api/hospitals/${editId}`, body, asRole('admin'));
      else await api.post('/api/hospitals', body, asRole('admin'));
      reset();
      load();
    } catch (err) { fail(err); }
  };

  const remove = async (h) => {
    if (!window.confirm(`Delete ${h.name}?`)) return;
    try {
      await api.delete(`/api/hospitals/${h._id}`, asRole('admin'));
      if (editId === h._id) reset();
      load();
    } catch (err) { fail(err); }
  };

  const field = (name, label, props) => (
    <label className="hosp-field">{label}
      <input name={name} value={form[name]} onChange={change} {...props} />
    </label>
  );

  return (
    <main className="hosp-page">
      <h1>Hospitals</h1>

      <ul className="hosp-strip" aria-label="Emergency unit load across hospitals">
        {LOADS.map((s) => {
          const n = hospitals.filter((h) => h.etuLoadStatus === s).length;
          return <li key={s} className={`hosp-${s}`} style={{ flexGrow: n || 0.4 }}><b>{n}</b> {s}</li>;
        })}
      </ul>

      <div className="hosp-layout">
        <ul className="hosp-list">
          {hospitals.length === 0 && <li className="hosp-row">No hospitals yet. Add the first one with the form.</li>}
          {hospitals.map((h) => (
            <li key={h._id} className={`hosp-row ${editId === h._id ? 'hosp-editing' : ''}`}>
              <div>
                <h2>{h.name}</h2>
                <p>{h.location.address || `${h.location.lat}, ${h.location.lng}`}</p>
                {h.emergencyHotline && <p>Hotline {h.emergencyHotline}</p>}
                <div className="hosp-tags">{h.capabilities.map((c) => <span key={c}>{c}</span>)}</div>
              </div>
              <div className="hosp-side">
                <Meter status={h.etuLoadStatus} />
                <div>
                  <button type="button" className="hosp-link" onClick={() => edit(h)}>Edit</button>
                  <button type="button" className="hosp-link hosp-danger" onClick={() => remove(h)}>Delete</button>
                </div>
              </div>
            </li>
          ))}
        </ul>

        <form className="hosp-form" onSubmit={save}>
          <h2>{editId ? 'Edit hospital' : 'Add a hospital'}</h2>
          {error && <p className="hosp-error" role="alert">{error}</p>}
          {field('name', 'Hospital name', { required: true })}
          {field('address', 'Address')}
          <div className="hosp-two">
            {field('lat', 'Latitude', { type: 'number', step: 'any', min: -90, max: 90, required: true })}
            {field('lng', 'Longitude', { type: 'number', step: 'any', min: -180, max: 180, required: true })}
          </div>
          {field('emergencyHotline', 'Emergency hotline', { type: 'tel' })}

          <fieldset>
            <legend>Capabilities</legend>
            <div className="hosp-pills">
              {[...new Set([...CAPS, ...form.capabilities])].map((c) => (
                <button type="button" key={c} aria-pressed={form.capabilities.includes(c)} onClick={() => toggle(c)}>{c}</button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>Emergency unit load</legend>
            <div className="hosp-segment">
              {LOADS.map((s) => (
                <label key={s}>
                  <input type="radio" name="etuLoadStatus" value={s} checked={form.etuLoadStatus === s} onChange={change} />
                  <span>{s}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <button className="hosp-save">{editId ? 'Save changes' : 'Add hospital'}</button>
          {editId && <button type="button" className="hosp-link" onClick={reset}>Cancel editing</button>}
        </form>
      </div>
    </main>
  );
}
