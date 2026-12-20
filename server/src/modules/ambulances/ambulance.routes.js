const express = require('express');
const ctrl = require('./ambulance.controller');
const { requireRole } = require('./mockAuth');

const router = express.Router();

// Any authenticated staff
router.get('/', requireRole(), ctrl.getAmbulances);
router.get('/:id', requireRole(), ctrl.getAmbulanceById);

// Admin only
router.post('/', requireRole('admin'), ctrl.createAmbulance);
router.put('/:id', requireRole('admin'), ctrl.updateAmbulance);
router.delete('/:id', requireRole('admin'), ctrl.deleteAmbulance);

// Crew + dispatcher
router.patch('/:id/status', requireRole('crew', 'dispatcher'), ctrl.updateStatus);
router.patch('/:id/traffic', requireRole('crew', 'dispatcher'), ctrl.updateTraffic);

module.exports = router;