const express = require('express');
const ctrl = require('./hospital.controller');
const { requireRole } = require('../ambulances/mockAuth');
const { etuReady, handover } = require('./handover.controller');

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

router.post('/:id/etu-ready', requireRole('hospital'), etuReady);
router.post('/:id/handover', requireRole('hospital'), handover);

module.exports = router;