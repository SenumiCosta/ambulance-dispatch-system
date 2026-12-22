const express = require('express');
const ctrl = require('./incident.controller');
// TEMPORARY: replace with Member 3's JWT/RBAC middleware when ready
const { requireRole } = require('../ambulances/mockAuth');

const router = express.Router();
const staff = requireRole('dispatcher', 'crew', 'hospital', 'admin');

// Public: callers never log in
router.post('/', ctrl.createIncident);
router.get('/track/:trackingCode', ctrl.trackIncident);

// Staff only
router.get('/', staff, ctrl.getIncidents);
router.get('/:id', staff, ctrl.validateId, ctrl.getIncidentById);
router.patch('/:id', staff, ctrl.validateId, ctrl.updateIncident);
router.delete('/:id', staff, ctrl.validateId, ctrl.deleteIncident);

module.exports = router;
