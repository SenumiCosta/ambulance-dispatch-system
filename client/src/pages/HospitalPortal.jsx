import { useCallback, useEffect, useState } from 'react';
import api, { asRole } from '../services/api';
import socket from '../services/socket';
import './HospitalPortal.css';

const CLOSED = ['Completed', 'Cancelled'];
const CAN_HANDOVER = ['Transporting', 'At Hospital'];

export default function HospitalPortal() {
  const [hospitals, setHospitals] = useState([]);
  const [hospitalId, setHospitalId] = useState('');
  const [incidents, setIncidents] = useState([]);
  const [etas, setEtas] = useState({});
  const [ready, setReady] = useState([]);
  const [error, setError] = useState('');

  const fail = (err) => setError(err.response?.data?.message || 'Cannot reach the server.');

  useEffect(() => {
    api.get('/api/hospitals').then((res) => {
      setHospitals(res.data);
      setHospitalId(res.data[0]?._id || '');
    }).catch(fail);
  }, []);

  const load = useCallback(() => api.get('/api/incidents', asRole('hospital')).then((res) => {
    const open = res.data.filter((i) => !CLOSED.includes(i.status));
    setIncidents(open);
    // Each incident's room carries its status changes and ambulance ETA
    open.forEach((i) => socket.emit('room:join', `incident:${i.trackingCode}`));
  }).catch(fail), []);

  useEffect(() => {
    const onLocation = (d) => setEtas((old) => ({ ...old, [d.ambulanceId]: d.etaMinutes }));
    if (!socket.connected) socket.connect();
    socket.on('ambulance:location', onLocation);
    socket.on('incident:updated', load);
    load();
    const timer = setInterval(load, 10000); // picks up brand new incidents
    return () => {
      clearInterval(timer);
      socket.off('ambulance:location', onLocation);
      socket.off('incident:updated', load);
    };
  }, [load]);

  const act = async (incident, action) => {
    if (action === 'handover' && !window.confirm(`Confirm handover for ${incident.trackingCode}?`)) return;
    try {
      await api.post(`/api/hospitals/${hospitalId}/${action}`, { incidentId: incident._id }, asRole('hospital'));
      setError('');
      if (action === 'etu-ready') setReady((old) => [...old, `${hospitalId}:${incident._id}`]);
      load();
    } catch (err) { fail(err); }
  };

  // Ours, or on board with no hospital chosen yet
  const incoming = incidents.filter((i) =>
    i.destinationHospital ? i.destinationHospital === hospitalId : CAN_HANDOVER.includes(i.status));

  return (
    <main className="portal">
      <header>
        <h1>Emergency unit</h1>
        <label>Hospital
          <select value={hospitalId} onChange={(e) => setHospitalId(e.target.value)}>
            {hospitals.map((h) => <option key={h._id} value={h._id}>{h.name}</option>)}
          </select>
        </label>
      </header>
      {error && <p className="portal-error" role="alert">{error}</p>}

      <h2>Incoming ambulances ({incoming.length})</h2>
      {incoming.length === 0 && <p className="portal-card portal-muted">No ambulances on the way right now.</p>}
      {incoming.map((i) => {
        const eta = etas[i.assignedAmbulance];
        const isReady = ready.includes(`${hospitalId}:${i._id}`);
        return (
          <article key={i._id} className={`portal-card portal-${i.priority}`}>
            <div className="portal-top">
              <div>
                <code>{i.trackingCode}</code> <span className="portal-tag">{i.priority} · {i.emergencyType}</span>
                <p className="portal-muted">{i.status}{!i.destinationHospital && ' · hospital not chosen yet'}</p>
              </div>
              <div className="portal-eta">
                <span className="portal-muted">ETA</span>
                <b>{i.status === 'At Hospital' ? 'Arrived' : i.status === 'Transporting' && eta != null ? `${Math.round(eta)} min` : 'Waiting'}</b>
              </div>
            </div>
            {i.notes && <p>{i.notes}</p>}
            <div className="portal-actions">
              <button type="button" disabled={isReady} onClick={() => act(i, 'etu-ready')}>{isReady ? 'Crew notified' : 'ETU Ready'}</button>
              <button type="button" className="portal-primary" disabled={!CAN_HANDOVER.includes(i.status)} onClick={() => act(i, 'handover')}>Confirm handover</button>
            </div>
          </article>
        );
      })}
    </main>
  );
}
