const mongoose = require('mongoose');
const Hospital = require('./hospital.model');

// Handles invalid ids like /api/hospitals/abc without crashing
const idIsValid = (id) => mongoose.isValidObjectId(id);

// GET /api/hospitals  (optional filters: ?capability=Trauma&etuLoadStatus=Normal)
const getHospitals = async (req, res) => {
  const filter = {};
  if (req.query.capability) filter.capabilities = req.query.capability;
  if (req.query.etuLoadStatus) filter.etuLoadStatus = req.query.etuLoadStatus;
  const hospitals = await Hospital.find(filter).sort({ name: 1 });
  res.json(hospitals);
};

// GET /api/hospitals/:id
const getHospitalById = async (req, res) => {
  if (!idIsValid(req.params.id)) return res.status(400).json({ message: 'Invalid hospital id' });
  const hospital = await Hospital.findById(req.params.id);
  if (!hospital) return res.status(404).json({ message: 'Hospital not found' });
  res.json(hospital);
};

// POST /api/hospitals (admin)
const createHospital = async (req, res) => {
  try {
    const hospital = await Hospital.create(req.body);
    res.status(201).json(hospital);
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: err.message });
    }
    throw err;
  }
};

// PUT /api/hospitals/:id (admin)
const updateHospital = async (req, res) => {
  if (!idIsValid(req.params.id)) return res.status(400).json({ message: 'Invalid hospital id' });
  try {
    const hospital = await Hospital.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!hospital) return res.status(404).json({ message: 'Hospital not found' });
    res.json(hospital);
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: err.message });
    }
    throw err;
  }
};

// DELETE /api/hospitals/:id (admin)
const deleteHospital = async (req, res) => {
  if (!idIsValid(req.params.id)) return res.status(400).json({ message: 'Invalid hospital id' });
  const hospital = await Hospital.findByIdAndDelete(req.params.id);
  if (!hospital) return res.status(404).json({ message: 'Hospital not found' });
  res.json({ message: 'Hospital deleted' });
};

// PATCH /api/hospitals/:id/etu-status (hospital)
const updateEtuStatus = async (req, res) => {
  if (!idIsValid(req.params.id)) return res.status(400).json({ message: 'Invalid hospital id' });
  const { etuLoadStatus } = req.body;
  if (!Hospital.ETU_LOAD_STATUSES.includes(etuLoadStatus)) {
    return res.status(400).json({ message: 'Invalid ETU load status' });
  }
  const hospital = await Hospital.findByIdAndUpdate(
    req.params.id,
    { etuLoadStatus },
    { new: true }
  );
  if (!hospital) return res.status(404).json({ message: 'Hospital not found' });
  res.json(hospital);
};

module.exports = {
  getHospitals,
  getHospitalById,
  createHospital,
  updateHospital,
  deleteHospital,
  updateEtuStatus,
};