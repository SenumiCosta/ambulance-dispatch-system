const express = require('express');
const ctrl = require('./hospital.controller');
const { requireRole } = require('../ambulances/mockAuth');

const router = express.Router();

// Public / staff: anyone can read hospitals
router.get('/', ctrl.getHospitals);
router.get('/:id', ctrl.getHospitalById);

// Admin only
router.post('/', requireRole('admin'), ctrl.createHospital);
router.put('/:id', requireRole('admin'), ctrl.updateHospital);
router.delete('/:id', requireRole('admin'), ctrl.deleteHospital);

// Hospital staff only
router.patch('/:id/etu-status', requireRole('hospital'), ctrl.updateEtuStatus);

module.exports = router;