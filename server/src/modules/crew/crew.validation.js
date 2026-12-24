const mongoose = require('mongoose');
const {
  ROLES,
  SHIFT_STATUSES,
  STAFF_ROLES_BY_ROLE,
  DEFAULT_STAFF_ROLE,
} = require('./crew.model');
const { isStrongEnough, MIN_PASSWORD_LENGTH } = require('./password');

// Fields each role is allowed to change through PUT /api/crew/:id.
// Anything else in the request body is ignored (mass-assignment protection).
const UPDATABLE_FIELDS = {
  admin: [
    'fullName',
    'email',
    'password',
    'role',
    'staffRole',
    'shiftStatus',
    'assignedAmbulance',
    'assignedHospital',
  ],
  // Dispatchers manage shifts and which ambulance a crew member is on
  dispatcher: ['shiftStatus', 'assignedAmbulance'],
};

const REGISTER_FIELDS = UPDATABLE_FIELDS.admin;

const pick = (source, fields) =>
  fields.reduce((out, field) => {
    if (source && source[field] !== undefined) out[field] = source[field];
    return out;
  }, {});

const isValidRef = (value) => value === null || value === '' || mongoose.isValidObjectId(value);

// Fills in derived values: default job title, and clears assignments that do not
// apply to the role (e.g. a hospital user cannot be assigned to an ambulance).
const normalise = (staff) => {
  const out = { ...staff };
  if (!out.staffRole && out.role) out.staffRole = DEFAULT_STAFF_ROLE[out.role];
  if (out.assignedAmbulance === '') out.assignedAmbulance = null;
  if (out.assignedHospital === '') out.assignedHospital = null;
  if (out.role && out.role !== 'crew') out.assignedAmbulance = null;
  if (out.role && out.role !== 'hospital') out.assignedHospital = null;
  return out;
};

// Business rules that a Mongoose schema alone cannot express.
// Returns an error message, or null when the staff record is valid.
const validateStaff = (staff, { requirePassword = false } = {}) => {
  if (!staff.fullName || !String(staff.fullName).trim()) return 'Full name is required';
  if (!staff.email) return 'Email is required';
  if (!ROLES.includes(staff.role)) return `Role must be one of: ${ROLES.join(', ')}`;

  const allowedStaffRoles = STAFF_ROLES_BY_ROLE[staff.role];
  if (staff.staffRole && !allowedStaffRoles.includes(staff.staffRole)) {
    return `Staff role for '${staff.role}' must be one of: ${allowedStaffRoles.join(', ')}`;
  }

  if (staff.shiftStatus && !SHIFT_STATUSES.includes(staff.shiftStatus)) {
    return `Shift status must be one of: ${SHIFT_STATUSES.join(', ')}`;
  }

  if (staff.assignedAmbulance && !isValidRef(staff.assignedAmbulance)) {
    return 'assignedAmbulance is not a valid id';
  }
  if (staff.assignedHospital && !isValidRef(staff.assignedHospital)) {
    return 'assignedHospital is not a valid id';
  }

  if ((requirePassword || staff.password !== undefined) && !isStrongEnough(staff.password)) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  }

  return null;
};

module.exports = { UPDATABLE_FIELDS, REGISTER_FIELDS, pick, normalise, validateStaff };
