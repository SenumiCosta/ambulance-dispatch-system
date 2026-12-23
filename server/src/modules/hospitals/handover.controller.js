const mongoose = require('mongoose');
const Hospital = require('./hospital.model');
const Incident = require('../incidents/incident.model');
const { emitIncidentUpdated } = require('../incidents/incident.socket');
const { getIO } = require('../../config/socket');

// Shared checks. Sends the error response itself and returns null if something is wrong.
const findPair = async (req, res) => {
  const { id } = req.params;
  const { incidentId } = req.body || {};
  const fail = (code, message) => {
    res.status(code).json({ message });
    return null;
  };

  if (!mongoose.isValidObjectId(id)) return fail(400, 'Invalid hospital id');
  if (!mongoose.isValidObjectId(incidentId)) return fail(400, 'A valid incidentId is required');

  const hospital = await Hospital.findById(id);
  if (!hospital) return fail(404, 'Hospital not found');
  const incident = await Incident.findById(incidentId);
  if (!incident) return fail(404, 'Incident not found');

  if (['Completed', 'Cancelled'].includes(incident.status)) return fail(409, 'Incident is already closed');
  if (incident.destinationHospital && String(incident.destinationHospital) !== id) {
    return fail(409, 'This patient is going to a different hospital');
  }
  return { hospital, incident };
};

const staffRooms = (incident) => {
  const rooms = ['dispatcher'];
  if (incident.assignedAmbulance) rooms.push(`crew:${incident.assignedAmbulance}`);
  return rooms;
};

// A socket problem must not turn a saved change into an error response
const notify = (send) => {
  try {
    send(getIO());
  } catch (err) {
    console.error('hospital notification failed:', err.message);
  }
};

// POST /api/hospitals/:id/etu-ready   body: { incidentId }
const etuReady = async (req, res) => {
  const pair = await findPair(req, res);
  if (!pair) return;
  const { hospital, incident } = pair;

  incident.destinationHospital = hospital._id;
  await incident.save();

  const payload = { incidentId: String(incident._id), hospitalId: String(hospital._id), hospitalName: hospital.name };
  notify((io) => {
    io.to(staffRooms(incident)).emit('hospital:etuReady', payload);
    emitIncidentUpdated(io, incident);
  });
  res.json(payload);
};

// POST /api/hospitals/:id/handover   body: { incidentId }
const handover = async (req, res) => {
  const pair = await findPair(req, res);
  if (!pair) return;
  const { hospital, incident } = pair;

  if (!['Transporting', 'At Hospital'].includes(incident.status)) {
    return res.status(409).json({ message: 'The patient is not on the way to hospital yet' });
  }
  incident.destinationHospital = hospital._id;
  incident.status = 'Completed';
  await incident.save();

  // The caller's room is public, so send only IDs and status
  const payload = { incidentId: String(incident._id), hospitalId: String(hospital._id), status: incident.status };
  notify((io) => {
    io.to([...staffRooms(incident), `incident:${incident.trackingCode}`]).emit('hospital:handoverConfirmed', payload);
    emitIncidentUpdated(io, incident);
  });
  res.json(payload);
};

module.exports = { etuReady, handover };
