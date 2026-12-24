const express = require('express');
const cors = require('cors');
const ambulanceRoutes = require('./modules/ambulances/ambulance.routes');
const hospitalRoutes = require('./modules/hospitals/hospital.routes');
const incidentRoutes = require('./modules/incidents/incident.routes');
const crewRoutes = require('./modules/crew/crew.routes');

const app = express();

app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json());

// Health check route
app.get('/api/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'ambulance-dispatch-api',
    timestamp: new Date().toISOString(),
  });
});

// TODO: Module routes will be mounted here by each team member
app.use('/api/incidents', incidentRoutes);
app.use('/api/ambulances', ambulanceRoutes);
app.use('/api/crew', crewRoutes);
app.use('/api/hospitals', hospitalRoutes);
// app.use('/api/patient-records', patientRecordRoutes);

// app.use('/api/dispatch-logs', dispatchLogRoutes);
const dispatchLogRoutes = require('./modules/dispatchLogs/dispatchLog.routes');
app.use('/api/dispatch-logs', dispatchLogRoutes);

module.exports = app;