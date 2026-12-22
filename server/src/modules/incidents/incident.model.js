const crypto = require('crypto');
const mongoose = require('mongoose');
const { INCIDENT_STATUSES } = require('./incident.status');

// No 0/O or 1/I/L, so a code can be read out over the phone without mistakes
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const CODE_LENGTH = 6;

/**
 * Creates a public tracking code such as EMG-4829A7.
 * The code is the caller's only credential, so it uses crypto.randomInt
 * instead of Math.random, which is predictable.
 */
const generateTrackingCode = () => {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) {
    code += ALPHABET[crypto.randomInt(ALPHABET.length)];
  }
  return `EMG-${code}`;
};

const EMERGENCY_TYPES = ['Cardiac', 'Trauma', 'Accident', 'Maternity', 'Other'];
const PRIORITIES = ['Critical', 'High', 'Medium'];

// Starting priority for each type. A dispatcher can change it later.
const DEFAULT_PRIORITY = {
  Cardiac: 'Critical',
  Trauma: 'High',
  Accident: 'High',
  Maternity: 'High',
  Other: 'Medium',
};

const incidentSchema = new mongoose.Schema(
  {
    trackingCode: {
      type: String,
      unique: true,
      immutable: true,
      default: generateTrackingCode,
    },
    callerName: {
      type: String,
      required: [true, 'Caller name is required'],
      trim: true,
      maxlength: 100,
    },
    callerPhone: {
      type: String,
      required: [true, 'Phone number is required'],
      // Drop spaces and dashes, so 077-123 4567 and 0771234567 are stored the same
      set: (value) => (typeof value === 'string' ? value.replace(/[\s()-]/g, '') : value),
      match: [/^\+?\d{9,15}$/, 'Phone number is not valid'],
    },
    emergencyType: {
      type: String,
      enum: EMERGENCY_TYPES,
      required: [true, 'Emergency type is required'],
    },
    priority: {
      type: String,
      enum: PRIORITIES,
      default() {
        return DEFAULT_PRIORITY[this.emergencyType];
      },
    },
    location: {
      lat: { type: Number, required: [true, 'Location is required'], min: -90, max: 90 },
      lng: { type: Number, required: [true, 'Location is required'], min: -180, max: 180 },
      address: { type: String, trim: true, maxlength: 300, default: '' },
    },
    // What the caller wrote about the emergency. Staff only: never shown on the tracking page.
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    status: { type: String, enum: INCIDENT_STATUSES, default: 'Pending' },
    // When each status began, for the timeline on the tracking page. Filled in by the hook below.
    statusHistory: {
      type: [{ _id: false, status: { type: String, enum: INCIDENT_STATUSES }, at: Date }],
      default: [],
    },
    assignedAmbulance: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ambulance',
      default: null,
    },
    destinationHospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hospital',
      default: null,
    },
  },
  { timestamps: true }
);

// Every status change is saved with save(), so this records all of them
incidentSchema.pre('save', function recordStatus() {
  if (this.isNew || this.isModified('status')) {
    this.statusHistory.push({ status: this.status, at: new Date() });
  }
});

module.exports = mongoose.model('Incident', incidentSchema);
