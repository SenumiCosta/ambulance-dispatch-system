const mongoose = require('mongoose');

const AMBULANCE_STATUSES = [
  'Available',
  'Dispatched',
  'On Scene',
  'Transporting',
  'Maintenance',
];

// Embedded medical supplies (no separate collection)
const supplySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 0, default: 0 },
    unit: { type: String, trim: true, default: 'pcs' },
  },
  { _id: false }
);

const ambulanceSchema = new mongoose.Schema(
  {
    vehicleNumber: {
      type: String,
      required: [true, 'Vehicle number is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    status: {
      type: String,
      enum: AMBULANCE_STATUSES,
      default: 'Available',
    },
    currentLocation: {
      lat: { type: Number, min: -90, max: 90, default: 6.9271 },
      lng: { type: Number, min: -180, max: 180, default: 79.8612 },
    },
    isTrafficDelayed: { type: Boolean, default: false },
    assignedCrew: [{ type: mongoose.Schema.Types.ObjectId, ref: 'CrewMember' }],
    medicalSupplies: [supplySchema],
  },
  { timestamps: true }
);

const Ambulance = mongoose.model('Ambulance', ambulanceSchema);

module.exports = Ambulance;
module.exports.AMBULANCE_STATUSES = AMBULANCE_STATUSES;