const mongoose = require('mongoose');
const Incident = require('./incident.model');
const { FROM_AMBULANCE_STATUS, canTransition } = require('./incident.status');

/**
 * Tells everyone watching an incident that it changed.
 * The caller's room is public (anyone with the code can join), so this sends
 * only IDs and status. Clients fetch the details they are allowed to see.
 */
const emitIncidentUpdated = (io, incident) => {
  io.to('dispatcher')
    .to(`incident:${incident.trackingCode}`)
    .emit('incident:updated', {
      incidentId: String(incident._id),
      trackingCode: incident.trackingCode,
      status: incident.status,
    });
};

/**
 * Keeps the incident in step with its ambulance. The crew screen already sends
 * 'ambulance:statusUpdated', so the same event also moves the incident forward
 * and saves it. A caller who refreshes the page then still sees the right step.
 */
const registerIncidentSocket = (io, socket) => {
  socket.on('ambulance:statusUpdated', async (data) => {
    const { incidentId, ambulanceId, status } = data || {};
    const nextStatus = FROM_AMBULANCE_STATUS[status];
    if (!nextStatus) return;
    if (!mongoose.isValidObjectId(incidentId) || !mongoose.isValidObjectId(ambulanceId)) return;

    try {
      const incident = await Incident.findById(incidentId);
      if (!incident || !canTransition(incident.status, nextStatus)) return;

      if (nextStatus === 'En Route') {
        // Accepting the job is what links this ambulance to the incident
        incident.assignedAmbulance = ambulanceId;
      } else if (String(incident.assignedAmbulance) !== String(ambulanceId)) {
        return; // a replaced ambulance must not move the incident on
      }

      incident.status = nextStatus;
      await incident.save();
      emitIncidentUpdated(io, incident);
    } catch (err) {
      console.error('incident status sync failed:', err.message);
    }
  });
};

module.exports = { registerIncidentSocket, emitIncidentUpdated };
