const express = require('express');
const {
  getAllLogs,
  getDispatchStats,
  suggestNearestAmbulance,
  getLogById,
  assignAmbulance,
  reassignAmbulance,
  updateLog,
  deleteLog,
} = require('./dispatchLog.controller');

const router = express.Router();

router.get('/', getAllLogs);
router.get('/stats', getDispatchStats);
router.post('/nearest', suggestNearestAmbulance);
router.get('/:id', getLogById);
router.post('/assign', assignAmbulance);
router.post('/reassign', reassignAmbulance);
router.put('/:id', updateLog);
router.delete('/:id', deleteLog);

module.exports = router;