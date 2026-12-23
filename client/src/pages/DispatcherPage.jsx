import { useEffect, useState, useCallback, useMemo } from 'react';
import '@fontsource-variable/figtree';
import api, { asRole } from '../services/api';
import socket from '../services/socket';
import LiveMap from '../components/LiveMap';
import './dispatcher.css';

const TEMP_DISPATCHER_ID = '000000000000000000000001';

function DispatcherPage() {
  const [incidents, setIncidents] = useState([]);
  const [ambulances, setAmbulances] = useState([]);
  const [hospitals, setHospitals] = useState([]);
  const [logs, setLogs] = useState([]);
  const [stats, setStats] = useState({
    totalDispatches: 0,
    totalReassignments: 0,
    avgResponseTimeSeconds: 0,
  });
  const [alerts, setAlerts] = useState([]);
  const [nearestInfo, setNearestInfo] = useState(null);
  const [error, setError] = useState('');

  const [mode, setMode] = useState('assign');
  const [selectedIncidentId, setSelectedIncidentId] = useState('');
  const [selectedAmbulanceId, setSelectedAmbulanceId] = useState('');
  const [previousAmbulanceId, setPreviousAmbulanceId] = useState('');
  const [reason, setReason] = useState('Nearest available unit');

  const fetchAllData = useCallback(async () => {
    try {
      const [incRes, ambRes, hospRes, logsRes, statsRes] = await Promise.all([
        api.get('/api/incidents', asRole('dispatcher')),
        api.get('/api/ambulances', asRole('dispatcher')),
        api.get('/api/hospitals'),
        api.get('/api/dispatch-logs'),
        api.get('/api/dispatch-logs/stats'),
      ]);
      setIncidents(incRes.data);
      setAmbulances(ambRes.data);
      setHospitals(hospRes.data);
      setLogs(logsRes.data);
      setStats(statsRes.data);
      setError('');
    } catch {
      setError('Backend API not reachable (start server + MongoDB to load live data).');
    }
  }, []);

  useEffect(() => {
    let active = true;

    Promise.all([
      api.get('/api/incidents', asRole('dispatcher')),
      api.get('/api/ambulances', asRole('dispatcher')),
      api.get('/api/hospitals'),
      api.get('/api/dispatch-logs'),
      api.get('/api/dispatch-logs/stats'),
    ])
      .then(([incRes, ambRes, hospRes, logsRes, statsRes]) => {
        if (!active) return;
        setIncidents(incRes.data);
        setAmbulances(ambRes.data);
        setHospitals(hospRes.data);
        setLogs(logsRes.data);
        setStats(statsRes.data);
        setError('');
      })
      .catch(() => {
        if (!active) return;
        setError('Backend API not reachable (start server + MongoDB to load live data).');
      });

    socket.emit('room:join', 'dispatcher');

    const handleLocation = ({ ambulanceId: id, lat, lng }) => {
      setAmbulances((prev) =>
        prev.map((amb) =>
          amb._id === id ? { ...amb, currentLocation: { lat, lng } } : amb
        )
      );
    };

    const handleTrafficDelay = ({
      ambulanceId: id,
      incidentId: incId,
      isDelayed,
      updatedEtaMinutes,
    }) => {
      setAmbulances((prev) =>
        prev.map((amb) =>
          amb._id === id ? { ...amb, isTrafficDelayed: isDelayed } : amb
        )
      );
      if (isDelayed) {
        setAlerts((prev) => [
          `Traffic Delay: Ambulance ${id} (Incident ${incId}) — New ETA: ${updatedEtaMinutes} min`,
          ...prev.slice(0, 4),
        ]);
      }
    };

    socket.on('ambulance:location', handleLocation);
    socket.on('ambulance:trafficDelay', handleTrafficDelay);
    socket.on('ambulance:statusUpdated', fetchAllData);
    socket.on('incident:created', fetchAllData);
    socket.on('incident:updated', fetchAllData);
    socket.on('dispatch:assigned', fetchAllData);
    socket.on('dispatch:reassigned', fetchAllData);

    return () => {
      active = false;
      socket.off('ambulance:location', handleLocation);
      socket.off('ambulance:trafficDelay', handleTrafficDelay);
      socket.off('ambulance:statusUpdated', fetchAllData);
      socket.off('incident:created', fetchAllData);
      socket.off('incident:updated', fetchAllData);
      socket.off('dispatch:assigned', fetchAllData);
      socket.off('dispatch:reassigned', fetchAllData);
    };
  }, [fetchAllData]);

  const markers = useMemo(() => {
    const incidentMarkers = incidents
      .filter((inc) => inc.location && inc.status !== 'Completed' && inc.status !== 'Cancelled')
      .map((inc) => ({
        id: `inc-${inc._id}`,
        lat: inc.location.lat,
        lng: inc.location.lng,
        label: `[INCIDENT] ${inc.trackingCode} — ${inc.emergencyType} (${inc.status})`,
      }));

    const ambulanceMarkers = ambulances
      .filter((amb) => amb.currentLocation)
      .map((amb) => ({
        id: `amb-${amb._id}`,
        lat: amb.currentLocation.lat,
        lng: amb.currentLocation.lng,
        label: `[AMBULANCE] ${amb.vehicleNumber} (${amb.status}${amb.isTrafficDelayed ? ' - TRAFFIC DELAY' : ''})`,
      }));

    const hospitalMarkers = hospitals
      .filter((h) => h.location)
      .map((h) => ({
        id: `hosp-${h._id}`,
        lat: h.location.lat,
        lng: h.location.lng,
        label: `[HOSPITAL] ${h.name} (ETU: ${h.etuLoadStatus})`,
      }));

    return [...incidentMarkers, ...ambulanceMarkers, ...hospitalMarkers];
  }, [incidents, ambulances, hospitals]);

  const activeIncidents = incidents.filter(
    (inc) => inc.status !== 'Completed' && inc.status !== 'Cancelled'
  );
  const availableAmbulances = ambulances.filter((amb) => amb.status === 'Available');
  const delayedCount = ambulances.filter((amb) => amb.isTrafficDelayed).length;

  const handleIncidentSelect = (incId) => {
    setSelectedIncidentId(incId);
    setNearestInfo(null);
    const chosen = incidents.find((i) => i._id === incId);
    setPreviousAmbulanceId(chosen?.assignedAmbulance || '');
  };

  const handleSuggestNearest = async () => {
    setError('');
    setNearestInfo(null);
    const chosen = incidents.find((i) => i._id === selectedIncidentId);
    if (!chosen?.location) {
      setError('Select an incident first to find the nearest available ambulance.');
      return;
    }

    try {
      const res = await api.post('/api/dispatch-logs/nearest', {
        lat: chosen.location.lat,
        lng: chosen.location.lng,
      });
      setNearestInfo(res.data);
      setSelectedAmbulanceId(res.data.ambulance._id);
    } catch (err) {
      setError(err.response?.data?.message || 'No available ambulances found.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const chosen = incidents.find((i) => i._id === selectedIncidentId);

    try {
      if (mode === 'assign') {
        await api.post('/api/dispatch-logs/assign', {
          incident: selectedIncidentId,
          ambulance: selectedAmbulanceId,
          dispatcher: TEMP_DISPATCHER_ID,
          trackingCode: chosen?.trackingCode,
          reason,
        });
      } else {
        await api.post('/api/dispatch-logs/reassign', {
          incident: selectedIncidentId,
          previousAmbulance: previousAmbulanceId,
          ambulance: selectedAmbulanceId,
          dispatcher: TEMP_DISPATCHER_ID,
          trackingCode: chosen?.trackingCode,
          reason,
        });
      }
      setSelectedIncidentId('');
      setSelectedAmbulanceId('');
      setPreviousAmbulanceId('');
      setNearestInfo(null);
      fetchAllData();
    } catch (err) {
      setError(err.response?.data?.message || 'Dispatch action failed');
    }
  };

  const handleMarkArrived = async (logId) => {
    try {
      await api.put(`/api/dispatch-logs/${logId}`, {
        arrivedOnSceneAt: new Date().toISOString(),
        actionType: 'Completed',
      });
      fetchAllData();
    } catch {
      setError('Failed to update dispatch log');
    }
  };

  const handleDelete = async (logId) => {
    try {
      await api.delete(`/api/dispatch-logs/${logId}`);
      fetchAllData();
    } catch {
      setError('Failed to delete dispatch log');
    }
  };

  const priorityClass = (priority) => {
    if (priority === 'Critical') return 'critical';
    if (priority === 'High') return 'high';
    return 'medium';
  };

  return (
    <div className="disp-page">
      <div className="disp-shell">
        <header className="disp-header">
          <div>
            <h1 className="disp-title">National Emergency Dispatch Control</h1>
            <p className="disp-subtitle">1990 Suwa Seriya Control Room — Live Fleet & Incident Operations</p>
          </div>
          <span className="disp-live-pill">
            <span className="disp-live-dot" />
            WEBSOCKET LIVE
          </span>
        </header>

        {error && <div className="disp-banner-error">{error}</div>}

        {alerts.length > 0 && (
          <div className="disp-banner-amber">
            <strong>Live Traffic Delay Alerts</strong>
            <ul>
              {alerts.map((msg, idx) => (
                <li key={idx}>{msg}</li>
              ))}
            </ul>
          </div>
        )}

        {/* KPI Stats Row */}
        <section className="disp-kpi-grid">
          <div className="disp-kpi-card">
            <div className="disp-kpi-label">Active Emergencies</div>
            <div className="disp-kpi-value red">{activeIncidents.length}</div>
            <div className="disp-kpi-sub">Open incidents in queue</div>
          </div>
          <div className="disp-kpi-card">
            <div className="disp-kpi-label">Available Ambulances</div>
            <div className="disp-kpi-value green">
              {availableAmbulances.length} / {ambulances.length}
            </div>
            <div className="disp-kpi-sub">Ready for immediate dispatch</div>
          </div>
          <div className="disp-kpi-card">
            <div className="disp-kpi-label">Traffic Delays</div>
            <div className="disp-kpi-value amber">{delayedCount}</div>
            <div className="disp-kpi-sub">Units reporting congestion</div>
          </div>
          <div className="disp-kpi-card">
            <div className="disp-kpi-label">Total Dispatches</div>
            <div className="disp-kpi-value blue">{stats.totalDispatches}</div>
            <div className="disp-kpi-sub">Re-assignments: {stats.totalReassignments}</div>
          </div>
          <div className="disp-kpi-card">
            <div className="disp-kpi-label">Avg Response Time</div>
            <div className="disp-kpi-value">{stats.avgResponseTimeSeconds}s</div>
            <div className="disp-kpi-sub">Dispatch to on-scene arrival</div>
          </div>
        </section>

        {/* Main 2-Column Operations Area */}
        <section className="disp-main-grid">
          <div className="disp-card">
            <div className="disp-card-head">
              <h2 className="disp-card-title">Live Operations Map</h2>
              <span className="disp-subtitle">Incidents, Ambulances & Hospitals</span>
            </div>
            <LiveMap markers={markers} height="470px" />
          </div>

          <div className="disp-right-stack">
            <div className="disp-card">
              <div className="disp-card-head">
                <h2 className="disp-card-title">Live Incoming Incidents</h2>
                <span className="disp-badge critical">AUTO-STREAMING</span>
              </div>
              <div className="disp-inc-list">
                {activeIncidents.length === 0 ? (
                  <p className="disp-subtitle">No active incidents right now.</p>
                ) : (
                  activeIncidents.map((inc) => (
                    <button
                      key={inc._id}
                      type="button"
                      className={`disp-inc-item ${selectedIncidentId === inc._id ? 'selected' : ''}`}
                      onClick={() => handleIncidentSelect(inc._id)}
                    >
                      <div>
                        <div className="disp-mono">
                          <strong>{inc.trackingCode}</strong> · {inc.emergencyType}
                        </div>
                        <div className="disp-inc-meta">
                          {inc.location?.address || 'Colombo'} · {inc.status}
                        </div>
                      </div>
                      <span className={`disp-badge ${priorityClass(inc.priority)}`}>
                        {inc.priority}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="disp-card">
              <div className="disp-card-head">
                <h2 className="disp-card-title">
                  {mode === 'assign' ? 'Assign Ambulance' : 'Re-assign Ambulance'}
                </h2>
              </div>

              <div className="disp-mode-row">
                <button
                  type="button"
                  className={`disp-btn ${mode === 'assign' ? 'disp-btn-primary' : ''}`}
                  onClick={() => {
                    setMode('assign');
                    setReason('Nearest available unit');
                  }}
                >
                  Assign Mode
                </button>
                <button
                  type="button"
                  className={`disp-btn ${mode === 'reassign' ? 'disp-btn-danger' : ''}`}
                  onClick={() => {
                    setMode('reassign');
                    setReason('Traffic delay reassignment');
                  }}
                >
                  Re-assign Mode
                </button>
              </div>

              <form onSubmit={handleSubmit} className="disp-form">
                <select
                  className="disp-select"
                  value={selectedIncidentId}
                  onChange={(e) => handleIncidentSelect(e.target.value)}
                  required
                >
                  <option value="">-- Select Active Incident --</option>
                  {activeIncidents.map((inc) => (
                    <option key={inc._id} value={inc._id}>
                      {inc.trackingCode} — {inc.emergencyType} ({inc.priority}) [{inc.status}]
                    </option>
                  ))}
                </select>

                <button type="button" className="disp-btn" onClick={handleSuggestNearest}>
                  Suggest Nearest Available Ambulance
                </button>

                {nearestInfo && (
                  <div className="disp-suggest-box">
                    Suggested: <strong className="disp-mono">{nearestInfo.ambulance.vehicleNumber}</strong> — {nearestInfo.distanceKm} km away (ETA ~{nearestInfo.etaMinutes} min)
                  </div>
                )}

                {mode === 'reassign' && (
                  <input
                    className="disp-input disp-mono"
                    placeholder="Previous Ambulance ID"
                    value={previousAmbulanceId}
                    onChange={(e) => setPreviousAmbulanceId(e.target.value)}
                    required
                  />
                )}

                <select
                  className="disp-select"
                  value={selectedAmbulanceId}
                  onChange={(e) => setSelectedAmbulanceId(e.target.value)}
                  required
                >
                  <option value="">-- Select Available Ambulance --</option>
                  {availableAmbulances.map((amb) => (
                    <option key={amb._id} value={amb._id}>
                      {amb.vehicleNumber} ({amb.status})
                    </option>
                  ))}
                </select>

                <input
                  className="disp-input"
                  placeholder="Dispatch reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />

                <button
                  type="submit"
                  className={`disp-btn ${mode === 'assign' ? 'disp-btn-primary' : 'disp-btn-danger'}`}
                >
                  {mode === 'assign' ? 'Dispatch Ambulance' : 'Confirm Re-assignment'}
                </button>
              </form>
            </div>
          </div>
        </section>

        {/* Dispatch Logs & Audit Table */}
        <section className="disp-card">
          <div className="disp-card-head">
            <h2 className="disp-card-title">Dispatch Logs & Audit Trail</h2>
            <span className="disp-subtitle">Assignment, reassignment, and response-time records</span>
          </div>
          <div className="disp-table-wrap">
            <table className="disp-table">
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Incident ID</th>
                  <th>Ambulance ID</th>
                  <th>Reason</th>
                  <th>Response Time</th>
                  <th>Controls</th>
                </tr>
              </thead>
              <tbody>
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan="6" style={{ textAlign: 'center', color: 'var(--muted)' }}>
                      No dispatch logs yet
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log._id}>
                      <td>
                        <span
                          className={`disp-badge ${
                            log.actionType === 'Completed'
                              ? 'completed'
                              : log.actionType === 'Reassigned'
                                ? 'high'
                                : 'medium'
                          }`}
                        >
                          {log.actionType}
                        </span>
                      </td>
                      <td className="disp-mono">{log.incident}</td>
                      <td className="disp-mono">{log.ambulance}</td>
                      <td>{log.reason}</td>
                      <td className="disp-mono">
                        {log.responseTimeSeconds != null ? `${log.responseTimeSeconds}s` : '-'}
                      </td>
                      <td>
                        <div className="disp-actions">
                          <button
                            type="button"
                            className="disp-btn disp-btn-sm disp-btn-primary"
                            onClick={() => handleMarkArrived(log._id)}
                          >
                            Mark Arrived
                          </button>
                          <button
                            type="button"
                            className="disp-btn disp-btn-sm disp-btn-danger"
                            onClick={() => handleDelete(log._id)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

export default DispatcherPage;