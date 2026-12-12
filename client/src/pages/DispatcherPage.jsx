import { useEffect, useState, useCallback } from 'react';
import api from '../services/api';
import socket from '../services/socket';
import LiveMap from '../components/LiveMap';

// Fallback demo markers until Member 1 (Incidents) & Member 2 (Ambulances) merge
const SAMPLE_MARKERS = [
  { id: 'amb-1', lat: 6.9147, lng: 79.8778, label: 'Ambulance WP-NA-1990 (Available)' },
  { id: 'amb-2', lat: 6.8916, lng: 79.8565, label: 'Ambulance WP-NB-2045 (Available)' },
  { id: 'inc-1', lat: 6.9344, lng: 79.8428, label: 'Incident EMG-1001 — Cardiac (Pending)' },
];

function DispatcherPage() {
  const [logs, setLogs] = useState([]);
  const [stats, setStats] = useState({
    totalDispatches: 0,
    totalReassignments: 0,
    avgResponseTimeSeconds: 0,
  });
  const [markers, setMarkers] = useState(SAMPLE_MARKERS);
  const [alerts, setAlerts] = useState([]);
  const [error, setError] = useState('');

  // Assign / Re-assign form state
  const [mode, setMode] = useState('assign');
  const [incidentId, setIncidentId] = useState('');
  const [ambulanceId, setAmbulanceId] = useState('');
  const [previousAmbulanceId, setPreviousAmbulanceId] = useState('');
  const [dispatcherId, setDispatcherId] = useState('');
  const [trackingCode, setTrackingCode] = useState('');
  const [reason, setReason] = useState('Nearest available unit');

  const fetchDispatchData = useCallback(async () => {
    try {
      const [logsRes, statsRes] = await Promise.all([
        api.get('/dispatch-logs'),
        api.get('/dispatch-logs/stats'),
      ]);
      setLogs(logsRes.data);
      setStats(statsRes.data);
      setError('');
    } catch {
      setError('Backend API not reachable (start server + MongoDB to load live logs).');
    }
  }, []);

  useEffect(() => {
    let active = true;

    Promise.all([api.get('/dispatch-logs'), api.get('/dispatch-logs/stats')])
      .then(([logsRes, statsRes]) => {
        if (!active) return;
        setLogs(logsRes.data);
        setStats(statsRes.data);
        setError('');
      })
      .catch(() => {
        if (!active) return;
        setError('Backend API not reachable (start server + MongoDB to load live logs).');
      });

    socket.emit('room:join', 'dispatcher');

    const handleLocation = ({ ambulanceId: id, lat, lng, etaMinutes }) => {
      setMarkers((prev) => {
        const filtered = prev.filter((m) => m.id !== id);
        return [
          ...filtered,
          { id, lat, lng, label: `Ambulance ${id} (ETA: ${etaMinutes || '?'} min)` },
        ];
      });
    };

    const handleTrafficDelay = ({
      ambulanceId: id,
      incidentId: incId,
      isDelayed,
      updatedEtaMinutes,
    }) => {
      if (isDelayed) {
        setAlerts((prev) => [
          `Traffic Delay: Ambulance ${id} (Incident ${incId}) — New ETA: ${updatedEtaMinutes} min`,
          ...prev.slice(0, 4),
        ]);
      }
    };

    const handleIncidentCreated = ({ incident }) => {
      if (incident?.location) {
        setMarkers((prev) => [
          ...prev,
          {
            id: incident._id,
            lat: incident.location.lat,
            lng: incident.location.lng,
            label: `NEW Incident ${incident.trackingCode} (${incident.emergencyType})`,
          },
        ]);
      }
    };

    socket.on('ambulance:location', handleLocation);
    socket.on('ambulance:trafficDelay', handleTrafficDelay);
    socket.on('incident:created', handleIncidentCreated);
    socket.on('dispatch:assigned', fetchDispatchData);
    socket.on('dispatch:reassigned', fetchDispatchData);

    return () => {
      active = false;
      socket.off('ambulance:location', handleLocation);
      socket.off('ambulance:trafficDelay', handleTrafficDelay);
      socket.off('incident:created', handleIncidentCreated);
      socket.off('dispatch:assigned', fetchDispatchData);
      socket.off('dispatch:reassigned', fetchDispatchData);
    };
  }, [fetchDispatchData]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (mode === 'assign') {
        await api.post('/dispatch-logs/assign', {
          incident: incidentId,
          ambulance: ambulanceId,
          dispatcher: dispatcherId,
          trackingCode,
          reason,
        });
      } else {
        await api.post('/dispatch-logs/reassign', {
          incident: incidentId,
          previousAmbulance: previousAmbulanceId,
          ambulance: ambulanceId,
          dispatcher: dispatcherId,
          trackingCode,
          reason,
        });
      }
      setIncidentId('');
      setAmbulanceId('');
      setPreviousAmbulanceId('');
      setTrackingCode('');
      fetchDispatchData();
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
      fetchDispatchData();
    } catch {
      setError('Failed to update dispatch log');
    }
  };

  const handleDelete = async (logId) => {
    try {
      await api.delete(`/dispatch-logs/${logId}`);
      fetchDispatchData();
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
          <strong>Total Dispatches:</strong> {stats.totalDispatches}
        </div>
        <div style={{ border: '1px solid #ccc', padding: '12px 16px', borderRadius: '6px', flex: 1 }}>
          <strong>Re-assignments:</strong> {stats.totalReassignments}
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
        <LiveMap markers={markers} height="380px" />
      </div>

      {/* Assign / Re-assign Form */}
      <div style={{ border: '1px solid #ccc', padding: '16px', borderRadius: '6px', marginBottom: '20px' }}>
        <h3>{mode === 'assign' ? 'Assign Ambulance' : 'Re-assign Ambulance'}</h3>
        <div style={{ marginBottom: '10px', display: 'flex', gap: '8px' }}>
          <button type="button" onClick={() => setMode('assign')}>Assign Mode</button>
          <button type="button" onClick={() => setMode('reassign')}>Re-assign Mode</button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '8px', maxWidth: '480px' }}>
          <input
            placeholder="Incident ObjectId"
            value={incidentId}
            onChange={(e) => setIncidentId(e.target.value)}
            required
          />
          {mode === 'reassign' && (
            <input
              placeholder="Previous Ambulance ObjectId"
              value={previousAmbulanceId}
              onChange={(e) => setPreviousAmbulanceId(e.target.value)}
              required
            />
          )}
          <input
            placeholder="Ambulance ObjectId"
            value={ambulanceId}
            onChange={(e) => setAmbulanceId(e.target.value)}
            required
          />
          <input
            placeholder="Dispatcher ObjectId"
            value={dispatcherId}
            onChange={(e) => setDispatcherId(e.target.value)}
            required
          />
          <input
            placeholder="Tracking Code (e.g. EMG-1001)"
            value={trackingCode}
            onChange={(e) => setTrackingCode(e.target.value)}
          />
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