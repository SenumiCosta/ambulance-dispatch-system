import { useEffect, useState, useCallback, useMemo } from 'react';
import api from '../services/api';
import socket from '../services/socket';
import LiveMap from '../components/LiveMap';

// Temporary header until Member 3 merges real JWT Auth
const DISPATCHER_HEADERS = { headers: { 'x-mock-role': 'dispatcher' } };
// Temporary valid 24-hex ObjectId for dispatcher until JWT login provides user._id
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

  // Assign / Re-assign form state
  const [mode, setMode] = useState('assign');
  const [selectedIncidentId, setSelectedIncidentId] = useState('');
  const [selectedAmbulanceId, setSelectedAmbulanceId] = useState('');
  const [previousAmbulanceId, setPreviousAmbulanceId] = useState('');
  const [reason, setReason] = useState('Nearest available unit');

  const fetchAllData = useCallback(async () => {
    try {
      const [incRes, ambRes, hospRes, logsRes, statsRes] = await Promise.all([
        api.get('/incidents', DISPATCHER_HEADERS),
        api.get('/ambulances', DISPATCHER_HEADERS),
        api.get('/hospitals'),
        api.get('/dispatch-logs'),
        api.get('/dispatch-logs/stats'),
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
      api.get('/incidents', DISPATCHER_HEADERS),
      api.get('/ambulances', DISPATCHER_HEADERS),
      api.get('/hospitals'),
      api.get('/dispatch-logs'),
      api.get('/dispatch-logs/stats'),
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

  // Combine real Incidents, Ambulances, and Hospitals into map markers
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

  const handleIncidentSelect = (incId) => {
    setSelectedIncidentId(incId);
    setNearestInfo(null);
    const chosen = incidents.find((i) => i._id === incId);
    if (chosen?.assignedAmbulance) {
      setPreviousAmbulanceId(chosen.assignedAmbulance);
    } else {
      setPreviousAmbulanceId('');
    }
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
      const res = await api.post('/dispatch-logs/nearest', {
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
        await api.post('/dispatch-logs/assign', {
          incident: selectedIncidentId,
          ambulance: selectedAmbulanceId,
          dispatcher: TEMP_DISPATCHER_ID,
          trackingCode: chosen?.trackingCode,
          reason,
        });
      } else {
        await api.post('/dispatch-logs/reassign', {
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
      await api.put(`/dispatch-logs/${logId}`, {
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
      await api.delete(`/dispatch-logs/${logId}`);
      fetchAllData();
    } catch {
      setError('Failed to delete dispatch log');
    }
  };

  return (
    <div style={{ padding: '20px', fontFamily: 'sans-serif', maxWidth: '1200px', margin: '0 auto' }}>
      <h2>Dispatcher Control Room</h2>

      {error && (
        <div style={{ padding: '10px', background: '#fee2e2', color: '#991b1b', marginBottom: '12px' }}>
          {error}
        </div>
      )}

      {/* Live Stats Row */}
      <div style={{ display: 'flex', gap: '16px', marginBottom: '16px', flexWrap: 'wrap' }}>
        <div style={{ border: '1px solid #ccc', padding: '12px 16px', borderRadius: '6px', flex: 1 }}>
          <strong>Active Incidents:</strong> {activeIncidents.length}
        </div>
        <div style={{ border: '1px solid #ccc', padding: '12px 16px', borderRadius: '6px', flex: 1 }}>
          <strong>Available Ambulances:</strong> {availableAmbulances.length} / {ambulances.length}
        </div>
        <div style={{ border: '1px solid #ccc', padding: '12px 16px', borderRadius: '6px', flex: 1 }}>
          <strong>Total Dispatches:</strong> {stats.totalDispatches} (Re-assigned: {stats.totalReassignments})
        </div>
        <div style={{ border: '1px solid #ccc', padding: '12px 16px', borderRadius: '6px', flex: 1 }}>
          <strong>Avg Response Time:</strong> {stats.avgResponseTimeSeconds}s
        </div>
      </div>

      {/* Live Traffic Alerts */}
      {alerts.length > 0 && (
        <div style={{ padding: '10px', background: '#fef3c7', marginBottom: '16px', borderRadius: '6px' }}>
          <strong>Live Traffic Alerts:</strong>
          <ul>
            {alerts.map((msg, idx) => (
              <li key={idx}>{msg}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Live Map */}
      <div style={{ marginBottom: '20px' }}>
        <LiveMap markers={markers} height="400px" />
      </div>

      {/* Assign / Re-assign Panel */}
      <div style={{ border: '1px solid #ccc', padding: '16px', borderRadius: '6px', marginBottom: '20px' }}>
        <h3>{mode === 'assign' ? 'Assign Ambulance' : 'Re-assign Ambulance'}</h3>
        <div style={{ marginBottom: '10px', display: 'flex', gap: '8px' }}>
          <button type="button" onClick={() => { setMode('assign'); setReason('Nearest available unit'); }}>
            Assign Mode
          </button>
          <button type="button" onClick={() => { setMode('reassign'); setReason('Traffic delay reassignment'); }}>
            Re-assign Mode
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '10px', maxWidth: '520px' }}>
          <select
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

          <button type="button" onClick={handleSuggestNearest}>
            Suggest Nearest Available Ambulance
          </button>

          {nearestInfo && (
            <div style={{ padding: '8px', background: '#dcfce7', borderRadius: '4px', fontSize: '0.9rem' }}>
              Recommended: <strong>{nearestInfo.ambulance.vehicleNumber}</strong> — {nearestInfo.distanceKm} km away (ETA ~{nearestInfo.etaMinutes} min)
            </div>
          )}

          {mode === 'reassign' && (
            <input
              placeholder="Previous Ambulance ID (auto-filled when incident selected)"
              value={previousAmbulanceId}
              onChange={(e) => setPreviousAmbulanceId(e.target.value)}
              required
            />
          )}

          <select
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
            placeholder="Reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />

          <button type="submit">
            {mode === 'assign' ? 'Dispatch Ambulance' : 'Confirm Re-assignment'}
          </button>
        </form>
      </div>

      {/* Dispatch Logs Table */}
      <h3>Dispatch Logs</h3>
      <table border="1" cellPadding="8" style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th>Action</th>
            <th>Incident</th>
            <th>Ambulance</th>
            <th>Reason</th>
            <th>Response Time (s)</th>
            <th>Controls</th>
          </tr>
        </thead>
        <tbody>
          {logs.length === 0 ? (
            <tr>
              <td colSpan="6" style={{ textAlign: 'center' }}>No dispatch logs yet</td>
            </tr>
          ) : (
            logs.map((log) => (
              <tr key={log._id}>
                <td>{log.actionType}</td>
                <td>{log.incident}</td>
                <td>{log.ambulance}</td>
                <td>{log.reason}</td>
                <td>{log.responseTimeSeconds ?? '-'}</td>
                <td>
                  <button type="button" onClick={() => handleMarkArrived(log._id)}>
                    Mark Arrived
                  </button>{' '}
                  <button type="button" onClick={() => handleDelete(log._id)}>
                    Delete
                  </button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default DispatcherPage;