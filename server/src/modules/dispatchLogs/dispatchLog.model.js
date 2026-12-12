const mongoose = require('mongoose');

const dispatchLogSchema = new mongoose.Schema(
  {
    incident: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Incident',
      required: true,
    },
    ambulance: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ambulance',
      required: true,
    },
    dispatcher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CrewMember',
      required: true,
    },
    actionType: {
      type: String,
      enum: ['Assigned', 'Reassigned', 'TrafficAlert', 'Completed'],
      default: 'Assigned',
      required: true,
    },
    previousAmbulance: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ambulance',
      default: null,
    },
    reason: {
      type: String,
      trim: true,
      default: 'Nearest available unit',
    },
    dispatchedAt: {
      type: Date,
      default: Date.now,
    },
    arrivedOnSceneAt: {
      type: Date,
      default: null,
    },
    handoverCompletedAt: {
      type: Date,
      default: null,
    },
    responseTimeSeconds: {
      type: Number,
      default: null,
      min: 0,
    },
  },
  { timestamps: true }
);

// Auto-calculate responseTimeSeconds whenever arrivedOnSceneAt is set
dispatchLogSchema.pre('save', function calculateResponseTime(next) {
  if (this.dispatchedAt && this.arrivedOnSceneAt) {
    const diffMs = this.arrivedOnSceneAt.getTime() - this.dispatchedAt.getTime();
    this.responseTimeSeconds = Math.max(0, Math.round(diffMs / 1000));
  }
  next();
});

module.exports = mongoose.model('DispatchLog', dispatchLogSchema);