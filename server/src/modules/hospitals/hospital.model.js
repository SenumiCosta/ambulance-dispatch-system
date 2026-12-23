const mongoose = require('mongoose');

const ETU_LOAD_STATUSES = ['Normal', 'Busy', 'Critical'];

const hospitalSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Hospital name is required'], trim: true },
    location: {
      lat: { type: Number, required: true, min: -90, max: 90 },
      lng: { type: Number, required: true, min: -180, max: 180 },
      address: { type: String, trim: true, default: '' },
    },
    emergencyHotline: { type: String, trim: true },
    capabilities: { type: [String], default: [] },
    etuLoadStatus: { type: String, enum: ETU_LOAD_STATUSES, default: 'Normal' },
  },
  { timestamps: true }
);

const Hospital = mongoose.model('Hospital', hospitalSchema);

module.exports = Hospital;
module.exports.ETU_LOAD_STATUSES = ETU_LOAD_STATUSES;