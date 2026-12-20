import { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import api, { asRole } from '../services/api';
import socket from '../services/socket';

// Backend status "Dispatched" is shown as "En Route" in the UI
const STATUS_LABEL = {
  Available: 'Available',
  Dispatched: 'En Route',
  'On Scene': 'On Scene',
  Transporting: 'Transporting',
  Maintenance: 'Maintenance',
};

const DEMO_DESTINATION = { lat: 6.9344, lng: 79.8428 };

const emojiIcon = (emoji) =>
  L.divIcon({
    html: `<span style="font-size:26px">${emoji}</span>`,
    className: '',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });

// Rough ETA: distance (km) / speed. Traffic slows the ambulance down.
const computeEta = (from, to, delayed) => {
  const km = Math.hypot(to.lat - from.lat, to.lng - from.lng) * 111;
  const speedKmh = delayed ? 15 : 40;
  return Math.max(1, Math.ceil((km / speedKmh) * 60));
};

export default function CrewDashboard() {
  const [ambulances, setAmbulances] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [status, setStatus] = useState('Available');
  const [assignment, setAssignment] = useState(null);
  const [position, setPosition] = useState({ lat: 6.9271, lng: 79.8612 });
  const [destination, setDestination] = useState(null);
  const [delayed, setDelayed] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [eta, setEta] = useState(null);
  const [message, setMessage] = useState('');

  const mapDivRef = useRef(null);
  const mapRef = useRef(null);
  const ambMarkerRef = useRef(null);
  const destMarkerRef = useRef(null);
  const lineRef = useRef(null);
  const timerRef = useRef(null);

  // Mutable copies so the 1-second timer always sees the latest values
  const posRef = useRef(position);
  const destRef = useRef(destination);
  const delayedRef = useRef(delayed);
  const assignmentRef = useRef(assignment);
  const selectedRef = useRef(selectedId);

  useEffect(() => { destRef.current = destination; }, [destination]);
  useEffect(() => { delayedRef.current = delayed; }, [delayed]);
  useEffect(() => { assignmentRef.current = assignment; }, [assignment]);
  useEffect(() => { selectedRef.current = selectedId; }, [selectedId]);

  // Load fleet list (for choosing which ambulance this crew drives)
  useEffect(() => {
    api.get('/api/ambulances', asRole('crew'))
      .then((res) => setAmbulances(res.data))
      .catch(() => setMessage('Could not load ambulances. Is the server running?'));
  }, []);

  const selectAmbulance = (id) => {
    setSelectedId(id);
    const amb = ambulances.find((a) => a._id === id);
    if (amb) {
      setStatus(amb.status);
      setDelayed(amb.isTrafficDelayed);
      posRef.current = amb.currentLocation;
      setPosition(amb.currentLocation);
    }
  };

  // Join this crew's socket room and listen for assignments
  useEffect(() => {
    if (!selectedId) return undefined;
    socket.emit('room:join', `crew:${selectedId}`);

    const onAssigned = async (payload) => {
      let dest = DEMO_DESTINATION;
      try {
        const res = await api.get(`/api/incidents/track/${payload.trackingCode}`);
        const incident = res.data.incident || res.data;
        if (incident?.location?.lat) dest = incident.location;
      } catch {
        // Incidents module not ready yet -> use demo destination
      }
      setDestination({ lat: dest.lat, lng: dest.lng });
      setAssignment(payload);
      setMessage('New emergency assigned! Please accept.');
    };

    socket.on('dispatch:assigned', onAssigned);
    return () => socket.off('dispatch:assigned', onAssigned);
  }, [selectedId]);

  // ---- Map setup ----
  useEffect(() => {
    const map = L.map(mapDivRef.current).setView([6.9271, 79.8612], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      ambMarkerRef.current = null;
      destMarkerRef.current = null;
      lineRef.current = null;
    };
  }, []);

  // ---- Keep map layers in sync with state ----
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!ambMarkerRef.current) {
      ambMarkerRef.current = L.marker([position.lat, position.lng], { icon: emojiIcon('🚑') }).addTo(map);
    } else {
      ambMarkerRef.current.setLatLng([position.lat, position.lng]);
    }

    if (destination) {
      if (!destMarkerRef.current) {
        destMarkerRef.current = L.marker([destination.lat, destination.lng], { icon: emojiIcon('📍') }).addTo(map);
      } else {
        destMarkerRef.current.setLatLng([destination.lat, destination.lng]);
      }
      const points = [[position.lat, position.lng], [destination.lat, destination.lng]];
      const color = delayed ? '#f97316' : '#2563eb'; // orange when stuck in traffic
      if (!lineRef.current) {
        lineRef.current = L.polyline(points, { color, weight: 5 }).addTo(map);
      } else {
        lineRef.current.setLatLngs(points);
        lineRef.current.setStyle({ color });
      }
    } else {
      if (destMarkerRef.current) { destMarkerRef.current.remove(); destMarkerRef.current = null; }
      if (lineRef.current) { lineRef.current.remove(); lineRef.current = null; }
    }
  }, [position, destination, delayed]);

  // ---- Helpers ----
  const changeStatus = useCallback(async (newStatus) => {
    const id = selectedRef.current;
    if (!id) return;
    try {
      await api.patch(`/api/ambulances/${id}/status`, { status: newStatus }, asRole('crew'));
      setStatus(newStatus);
      socket.emit('ambulance:statusUpdated', {
        incidentId: assignmentRef.current?.incidentId,
        ambulanceId: id,
        status: newStatus,
        trackingCode: assignmentRef.current?.trackingCode,
      });
    } catch {
      setMessage('Failed to update status');
    }
  }, []);

  const stopSimulation = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setSimulating(false);
  }, []);

  const tick = useCallback(() => {
    const dest = destRef.current;
    if (!dest) return;
    const pos = posRef.current;
    const dLat = dest.lat - pos.lat;
    const dLng = dest.lng - pos.lng;
    const dist = Math.hypot(dLat, dLng);
    const step = delayedRef.current ? 0.00015 : 0.0004; // slower in traffic (demo speed)

    let next;
    if (dist <= step) {
      next = { lat: dest.lat, lng: dest.lng };
    } else {
      next = { lat: pos.lat + (dLat / dist) * step, lng: pos.lng + (dLng / dist) * step };
    }
    posRef.current = next;
    setPosition(next);

    const etaMinutes = dist <= step ? 0 : computeEta(next, dest, delayedRef.current);
    setEta(etaMinutes);

    socket.emit('ambulance:location', {
      ambulanceId: selectedRef.current,
      trackingCode: assignmentRef.current?.trackingCode,
      lat: next.lat,
      lng: next.lng,
      etaMinutes,
    });

    if (dist <= step) {
      stopSimulation();
      setMessage('Arrived at destination.');
    }
  }, [stopSimulation]);

  const startSimulation = useCallback(() => {
    if (timerRef.current || !destRef.current) return;
    setSimulating(true);
    timerRef.current = setInterval(tick, 1000);
  }, [tick]);

  useEffect(() => () => {
    if (timerRef.current) clearInterval(timerRef.current);
  }, []);

  // ---- Button handlers ----
  const handleAccept = async () => {
    await changeStatus('Dispatched'); // shown as "En Route"
    setMessage('Accepted. En Route.');
    startSimulation();
  };

  const handleOnScene = async () => {
    stopSimulation();
    await changeStatus('On Scene');
  };

  const handleTransporting = async () => {
    await changeStatus('Transporting');
  };

  const handleComplete = async () => {
    stopSimulation();
    await changeStatus('Available');
    setAssignment(null);
    setDestination(null);
    setEta(null);
    setMessage('Incident completed. Ambulance available.');
  };

  const toggleTraffic = async () => {
    const id = selectedRef.current;
    if (!id) return;
    const next = !delayed;
    try {
      await api.patch(`/api/ambulances/${id}/traffic`, { isTrafficDelayed: next }, asRole('crew'));
      setDelayed(next);
      delayedRef.current = next;
      const updatedEta = destRef.current ? computeEta(posRef.current, destRef.current, next) : null;
      setEta(updatedEta);
      socket.emit('ambulance:trafficDelay', {
        ambulanceId: id,
        incidentId: assignmentRef.current?.incidentId,
        trackingCode: assignmentRef.current?.trackingCode,
        isDelayed: next,
        updatedEtaMinutes: updatedEta,
      });
    } catch {
      setMessage('Failed to update traffic status');
    }
  };

  // Demo button so the crew screen can be tested without the dispatcher module
  const simulateIncomingAlert = () => {
    setDestination(DEMO_DESTINATION);
    setAssignment({ incidentId: 'demo-incident', trackingCode: 'EMG-DEMO01' });
    setMessage('Demo emergency assigned! Please accept.');
  };

  const canAccept = assignment && status === 'Available';
  const active = status === 'Dispatched' || status === 'On Scene' || status === 'Transporting';

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto', padding: 16, fontFamily: 'sans-serif' }}>
      <h2>Ambulance Crew Dashboard</h2>

      <label>
        Ambulance:{' '}
        <select value={selectedId} onChange={(e) => selectAmbulance(e.target.value)}>
          <option value="">-- select your ambulance --</option>
          {ambulances.map((a) => (
            <option key={a._id} value={a._id}>{a.vehicleNumber}</option>
          ))}
        </select>
      </label>

      <p>
        Status: <b>{STATUS_LABEL[status] || status}</b>
        {delayed && <span style={{ color: '#f97316' }}> | Stuck in Traffic</span>}
        {eta !== null && <span> | ETA: <b>{eta} min</b></span>}
      </p>

      {message && <p style={{ background: '#fef3c7', padding: 8, borderRadius: 4 }}>{message}</p>}

      {assignment && (
        <div style={{ border: '2px solid #dc2626', padding: 12, borderRadius: 6, marginBottom: 12 }}>
          <b>🚨 Emergency Assignment</b>
          <div>Tracking code: {assignment.trackingCode}</div>
          {canAccept && (
            <button onClick={handleAccept} style={{ marginTop: 8 }}>
              Accept
            </button>
          )}
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        <button disabled={!active || status === 'On Scene'} onClick={handleOnScene}>On Scene</button>
        <button disabled={status !== 'On Scene'} onClick={handleTransporting}>Transporting</button>
        <button disabled={!active} onClick={handleComplete}>Complete (Available)</button>
        <button disabled={!selectedId} onClick={toggleTraffic}>
          {delayed ? 'Clear Traffic' : 'Stuck in Traffic'}
        </button>
        <button disabled={!destination || simulating} onClick={startSimulation}>Start GPS Simulator</button>
        <button disabled={!simulating} onClick={stopSimulation}>Stop GPS Simulator</button>
        <button disabled={!selectedId || !!assignment} onClick={simulateIncomingAlert}>
          Demo: simulate incoming alert
        </button>
      </div>

      <div ref={mapDivRef} style={{ height: 420, width: '100%', borderRadius: 6 }} />
    </div>
  );
}