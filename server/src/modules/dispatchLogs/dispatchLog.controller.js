const DispatchLog = require('./dispatchLog.model');
const Ambulance = require('../ambulances/ambulance.model');
const Incident = require('../incidents/incident.model');
const { findNearestAvailableAmbulance } = require('./haversine');
const { getIO } = require('../../config/socket');

const emitToRooms = (rooms, eventName, payload) => {
  try {
    const io = getIO();
    rooms.filter(Boolean).forEach((room) => {
      io.to(room).emit(eventName, payload);
    });
  } catch {
    return;
  }
};

// GET /api/dispatch-logs
const getAllLogs = async (_req, res) => {
  try {
    const logs = await DispatchLog.find().sort({ createdAt: -1 });
    return res.status(200).json(logs);
  } catch (err) {
    return res.status(500).json({ message: 'Failed to fetch dispatch logs', error: err.message });
  }
};

// GET /api/dispatch-logs/stats
const getDispatchStats = async (_req, res) => {
  try {
    const logs = await DispatchLog.find();
    const totalDispatches = logs.length;
    const totalReassignments = logs.filter((l) => l.actionType === 'Reassigned').length;

    const completedWithTime = logs.filter((l) => typeof l.responseTimeSeconds === 'number');
    const avgResponseTimeSeconds =
      completedWithTime.length > 0
        ? Math.round(
            completedWithTime.reduce((sum, l) => sum + l.responseTimeSeconds, 0) /
              completedWithTime.length
          )
        : 0;

    return res.status(200).json({
      totalDispatches,
      totalReassignments,
      avgResponseTimeSeconds,
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to calculate stats', error: err.message });
  }
};

// POST /api/dispatch-logs/nearest
const suggestNearestAmbulance = async (req, res) => {
  try {
    const { lat, lng } = req.body;
    if (typeof lat !== 'number' || typeof lng !== 'number') {
      return res.status(400).json({ message: 'Numeric lat and lng are required' });
    }

    const availableAmbulances = await Ambulance.find({ status: 'Available' });
    const nearest = findNearestAvailableAmbulance({ lat, lng }, availableAmbulances);

    if (!nearest) {
      return res.status(404).json({ message: 'No available ambulances found' });
    }

    return res.status(200).json(nearest);
  } catch (err) {
    return res.status(500).json({ message: 'Failed to find nearest ambulance', error: err.message });
  }
};

// GET /api/dispatch-logs/:id
const getLogById = async (req, res) => {
  try {
    const log = await DispatchLog.findById(req.params.id);
    if (!log) {
      return res.status(404).json({ message: 'Dispatch log not found' });
    }
    return res.status(200).json(log);
  } catch (err) {
    return res.status(400).json({ message: 'Invalid dispatch log ID', error: err.message });
  }
};

// POST /api/dispatch-logs/assign
const assignAmbulance = async (req, res) => {
  try {
    const { incident, ambulance, dispatcher, reason, trackingCode } = req.body;

    if (!incident || !ambulance || !dispatcher) {
      return res.status(400).json({
        message: 'incident, ambulance, and dispatcher are required',
      });
    }

    const log = await DispatchLog.create({
      incident,
      ambulance,
      dispatcher,
      actionType: 'Assigned',
      reason: reason || 'Nearest available unit',
    });

    // Sync Ambulance and Incident statuses in MongoDB
    await Ambulance.findByIdAndUpdate(ambulance, {
      status: 'Dispatched',
      isTrafficDelayed: false,
    });
    const updatedIncident = await Incident.findByIdAndUpdate(
      incident,
      { status: 'Assigned', assignedAmbulance: ambulance },
      { new: true }
    );

    const resolvedCode = trackingCode || updatedIncident?.trackingCode || null;

    emitToRooms(
      ['dispatcher', `crew:${ambulance}`, resolvedCode ? `incident:${resolvedCode}` : null],
      'dispatch:assigned',
      { incidentId: incident, trackingCode: resolvedCode, ambulance, dispatchLog: log }
    );

    return res.status(201).json(log);
  } catch (err) {
    return res.status(400).json({ message: 'Failed to assign ambulance', error: err.message });
  }
};

// POST /api/dispatch-logs/reassign
const reassignAmbulance = async (req, res) => {
  try {
    const { incident, previousAmbulance, ambulance, dispatcher, reason, trackingCode } = req.body;

    if (!incident || !previousAmbulance || !ambulance || !dispatcher) {
      return res.status(400).json({
        message: 'incident, previousAmbulance, ambulance, and dispatcher are required',
      });
    }

    const log = await DispatchLog.create({
      incident,
      previousAmbulance,
      ambulance,
      dispatcher,
      actionType: 'Reassigned',
      reason: reason || 'Traffic delay reassignment',
    });

    // Free old ambulance, dispatch new ambulance, and update incident
    await Ambulance.findByIdAndUpdate(previousAmbulance, {
      status: 'Available',
      isTrafficDelayed: false,
    });
    await Ambulance.findByIdAndUpdate(ambulance, {
      status: 'Dispatched',
      isTrafficDelayed: false,
    });
    const updatedIncident = await Incident.findByIdAndUpdate(
      incident,
      { assignedAmbulance: ambulance },
      { new: true }
    );

    const resolvedCode = trackingCode || updatedIncident?.trackingCode || null;

    emitToRooms(
      [
        'dispatcher',
        `crew:${previousAmbulance}`,
        `crew:${ambulance}`,
        resolvedCode ? `incident:${resolvedCode}` : null,
      ],
      'dispatch:reassigned',
      {
        incidentId: incident,
        oldAmbulanceId: previousAmbulance,
        newAmbulance: ambulance,
        reason: log.reason,
      }
    );

    return res.status(201).json(log);
  } catch (err) {
    return res.status(400).json({ message: 'Failed to reassign ambulance', error: err.message });
  }
};

// PUT /api/dispatch-logs/:id
const updateLog = async (req, res) => {
  try {
    const log = await DispatchLog.findById(req.params.id);
    if (!log) {
      return res.status(404).json({ message: 'Dispatch log not found' });
    }

    const { arrivedOnSceneAt, handoverCompletedAt, actionType, reason } = req.body;
    if (arrivedOnSceneAt !== undefined) log.arrivedOnSceneAt = arrivedOnSceneAt;
    if (handoverCompletedAt !== undefined) log.handoverCompletedAt = handoverCompletedAt;
    if (actionType !== undefined) log.actionType = actionType;
    if (reason !== undefined) log.reason = reason;

    const updated = await log.save();
    return res.status(200).json(updated);
  } catch (err) {
    return res.status(400).json({ message: 'Failed to update dispatch log', error: err.message });
  }
};

// DELETE /api/dispatch-logs/:id
const deleteLog = async (req, res) => {
  try {
    const deleted = await DispatchLog.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: 'Dispatch log not found' });
    }
    return res.status(200).json({ message: 'Dispatch log deleted', id: deleted._id });
  } catch (err) {
    return res.status(400).json({ message: 'Failed to delete dispatch log', error: err.message });
  }
};

module.exports = {
  getAllLogs,
  getDispatchStats,
  suggestNearestAmbulance,
  getLogById,
  assignAmbulance,
  reassignAmbulance,
  updateLog,
  deleteLog,
};