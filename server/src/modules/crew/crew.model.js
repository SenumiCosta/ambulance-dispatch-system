const mongoose = require('mongoose');

// System access level (used by the RBAC middleware)
const ROLES = ['admin', 'dispatcher', 'crew', 'hospital'];

// Job title of the staff member
const STAFF_ROLES = ['Driver', 'Paramedic', 'Dispatcher', 'HospitalStaff', 'Admin'];

const SHIFT_STATUSES = ['On Duty', 'Off Duty'];

// Which job titles are valid for each access role
const STAFF_ROLES_BY_ROLE = {
  admin: ['Admin'],
  dispatcher: ['Dispatcher'],
  crew: ['Driver', 'Paramedic'],
  hospital: ['HospitalStaff'],
};

// Default job title when the admin does not pick one
const DEFAULT_STAFF_ROLE = {
  admin: 'Admin',
  dispatcher: 'Dispatcher',
  crew: 'Paramedic',
  hospital: 'HospitalStaff',
};

const crewMemberSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: [true, 'Full name is required'], trim: true },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, 'Email is not valid'],
    },
    // Never returned by queries unless explicitly selected with '+passwordHash'
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, required: [true, 'Role is required'] },
    staffRole: { type: String, enum: STAFF_ROLES },
    shiftStatus: { type: String, enum: SHIFT_STATUSES, default: 'Off Duty' },
    assignedAmbulance: { type: mongoose.Schema.Types.ObjectId, ref: 'Ambulance', default: null },
    assignedHospital: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital', default: null },
  },
  {
    timestamps: true,
    toJSON: {
      // Defence in depth: strip the hash even if it was selected
      transform: (_doc, ret) => {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

const CrewMember = mongoose.model('CrewMember', crewMemberSchema);

module.exports = CrewMember;
module.exports.ROLES = ROLES;
module.exports.STAFF_ROLES = STAFF_ROLES;
module.exports.SHIFT_STATUSES = SHIFT_STATUSES;
module.exports.STAFF_ROLES_BY_ROLE = STAFF_ROLES_BY_ROLE;
module.exports.DEFAULT_STAFF_ROLE = DEFAULT_STAFF_ROLE;
