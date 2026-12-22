const mongoose = require('mongoose');
const Incident = require('./incident.model');
const { INCIDENT_STATUSES, canTransition } = require('./incident.status');
const { emitIncidentUpdated } = require('./incident.socket');
const { getIO } = require('../../config/socket');

const MAX_CODE_ATTEMPTS = 5;

// Only these fields can be changed through PATCH
const EDITABLE_FIELDS = [
  'callerName',
  'callerPhone',
  'emergencyType',
  'priority',
  'location',
  'notes',
  'status',
  'assignedAmbulance',
  'destinationHospital',
];

// Runs a broadcast, or does nothing when there is no socket server (API-only tests)
const withIO = (broadcast) => {
  let io;
  try {
    io = getIO();
  } catch {
    return;
  }
  broadcast(io);
};

const isClientError = (err) =>
  ['ValidationError', 'CastError', 'ObjectExpectedError'].includes(err.name);

const isDuplicateCode = (err) => err.code === 11000 && Boolean(err.keyPattern?.trackingCode);

// Two requests could draw the same random code, so try again with a new one
const createWithUniqueCode = async (fields) => {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await Incident.create(fields);
    } catch (err) {
      if (!isDuplicateCode(err) || attempt === MAX_CODE_ATTEMPTS) throw err;
    }
  }
};

// Rejects malformed IDs before they reach the database
const validateId = (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid incident ID' });
  }
  return next();
};

// POST /api/incidents (public)
const createIncident = async (req, res) => {
  // Pick fields one by one: the public must not set status, priority or ambulance
  const { callerName, callerPhone, emergencyType, location, notes } = req.body || {};
  try {
    const incident = await createWithUniqueCode({
      callerName,
      callerPhone,
      emergencyType,
      location,
      notes,
    });
    withIO((io) => io.to('dispatcher').emit('incident:created', { incident }));
    return res.status(201).json(incident);
  } catch (err) {
    if (isClientError(err)) return res.status(400).json({ message: err.message });
    throw err;
  }
};

// GET /api/incidents/track/:trackingCode (public)
const trackIncident = async (req, res) => {
  const trackingCode = req.params.trackingCode.trim().toUpperCase();

  // Caller name, phone and notes are left out, because anyone with the code can see this
  const query = Incident.findOne({ trackingCode })
    .select('-callerName -callerPhone -notes')
    .populate('assignedAmbulance', 'vehicleNumber currentLocation isTrafficDelayed');
  // The Hospital model arrives with Member 4's module
  if (mongoose.models.Hospital) {
    query.populate('destinationHospital', 'name location');
  }

  const incident = await query;
  if (!incident) return res.status(404).json({ message: 'Tracking code not found' });
  return res.json(incident);
};

// GET /api/incidents (staff), optional ?status=Pending
const getIncidents = async (req, res) => {
  const { status } = req.query;
  if (status !== undefined && !INCIDENT_STATUSES.includes(status)) {
    return res.status(400).json({ message: 'Invalid status' });
  }
  const incidents = await Incident.find(status ? { status } : {}).sort({ createdAt: -1 });
  return res.json(incidents);
};

// GET /api/incidents/:id (staff)
const getIncidentById = async (req, res) => {
  const incident = await Incident.findById(req.params.id);
  if (!incident) return res.status(404).json({ message: 'Incident not found' });
  return res.json(incident);
};

// PATCH /api/incidents/:id (staff)
const updateIncident = async (req, res) => {
  const incident = await Incident.findById(req.params.id);
  if (!incident) return res.status(404).json({ message: 'Incident not found' });

  const changes = {};
  for (const field of EDITABLE_FIELDS) {
    if (req.body?.[field] !== undefined) changes[field] = req.body[field];
  }
  if (Object.keys(changes).length === 0) {
    return res.status(400).json({ message: 'No valid fields to update' });
  }

  if (changes.status !== undefined) {
    if (!INCIDENT_STATUSES.includes(changes.status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }
    if (!canTransition(incident.status, changes.status)) {
      return res.status(409).json({
        message: `Cannot change status from ${incident.status} to ${changes.status}`,
      });
    }
  }

  try {
    incident.set(changes);
    await incident.save();
  } catch (err) {
    if (isClientError(err)) return res.status(400).json({ message: err.message });
    throw err;
  }
  withIO((io) => emitIncidentUpdated(io, incident));
  return res.json(incident);
};

// DELETE /api/incidents/:id (staff)
const deleteIncident = async (req, res) => {
  const incident = await Incident.findByIdAndDelete(req.params.id);
  if (!incident) return res.status(404).json({ message: 'Incident not found' });
  return res.json({ message: 'Incident deleted' });
};

module.exports = {
  validateId,
  createIncident,
  trackIncident,
  getIncidents,
  getIncidentById,
  updateIncident,
  deleteIncident,
};
