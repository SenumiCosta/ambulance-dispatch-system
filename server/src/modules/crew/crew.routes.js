const express = require('express');
const ctrl = require('./crew.controller');
const { requireRole } = require('../../middleware/auth');
const { loginRateLimit } = require('../../middleware/loginRateLimit');

const router = express.Router();

// Public (staff only - there is no public self-registration)
router.post('/login', loginRateLimit, ctrl.login);

// Any logged-in staff member
router.get('/me', requireRole(), ctrl.getMe);

// Admin only: provision staff accounts
router.post('/register', requireRole('admin'), ctrl.register);

// Admin + dispatcher (dispatchers are limited to crew shift/ambulance changes in the controller)
router.get('/', requireRole('admin', 'dispatcher'), ctrl.getCrewMembers);
router.get('/:id', requireRole('admin', 'dispatcher'), ctrl.getCrewMemberById);
router.put('/:id', requireRole('admin', 'dispatcher'), ctrl.updateCrewMember);
router.delete('/:id', requireRole('admin', 'dispatcher'), ctrl.deleteCrewMember);

module.exports = router;
