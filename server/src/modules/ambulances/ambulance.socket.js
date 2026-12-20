const Ambulance = require('./ambulance.model');

/**
 * Registers ambulance-related socket events on a connected socket.
 * Called from config/socket.js inside io.on('connection').
 */
const registerAmbulanceSocket = (io, socket) => {
  // Crew -> Server -> dispatcher, incident:<code>, hospital:<id>
  socket.on('ambulance:location', async (data) => {
    const { ambulanceId, trackingCode, hospitalId, lat, lng, etaMinutes } = data || {};
    if (!ambulanceId || typeof lat !== 'number' || typeof lng !== 'number') return;

    try {
      await Ambulance.findByIdAndUpdate(ambulanceId, { currentLocation: { lat, lng } });
    } catch (err) {
      console.error('ambulance:location save failed:', err.message);
      return;
    }

    const payload = { ambulanceId, trackingCode, hospitalId, lat, lng, etaMinutes };
    io.to('dispatcher').emit('ambulance:location', payload);
    if (trackingCode) io.to(`incident:${trackingCode}`).emit('ambulance:location', payload);
    if (hospitalId) io.to(`hospital:${hospitalId}`).emit('ambulance:location', payload);
  });

  // Crew -> Server -> dispatcher, incident:<code>, hospital:<id>
  socket.on('ambulance:statusUpdated', async (data) => {
    const { incidentId, ambulanceId, status, trackingCode, hospitalId } = data || {};
    if (!ambulanceId || !Ambulance.AMBULANCE_STATUSES.includes(status)) return;

    try {
      await Ambulance.findByIdAndUpdate(ambulanceId, { status });
    } catch (err) {
      console.error('ambulance:statusUpdated save failed:', err.message);
      return;
    }

    const payload = { incidentId, ambulanceId, status, trackingCode };
    io.to('dispatcher').emit('ambulance:statusUpdated', payload);
    if (trackingCode) io.to(`incident:${trackingCode}`).emit('ambulance:statusUpdated', payload);
    if (hospitalId) io.to(`hospital:${hospitalId}`).emit('ambulance:statusUpdated', payload);
  });

  // Crew -> Server -> dispatcher, incident:<code>
  socket.on('ambulance:trafficDelay', async (data) => {
    const { ambulanceId, incidentId, isDelayed, updatedEtaMinutes, trackingCode } = data || {};
    if (!ambulanceId || typeof isDelayed !== 'boolean') return;

    try {
      await Ambulance.findByIdAndUpdate(ambulanceId, { isTrafficDelayed: isDelayed });
    } catch (err) {
      console.error('ambulance:trafficDelay save failed:', err.message);
      return;
    }

    const payload = { ambulanceId, incidentId, isDelayed, updatedEtaMinutes };
    io.to('dispatcher').emit('ambulance:trafficDelay', payload);
    if (trackingCode) io.to(`incident:${trackingCode}`).emit('ambulance:trafficDelay', payload);
  });
};

module.exports = { registerAmbulanceSocket };