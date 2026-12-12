const Ambulance = require('./ambulance.model');

// GET /api/ambulances
const getAmbulances = async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  const ambulances = await Ambulance.find(filter).sort({ vehicleNumber: 1 });
  res.json(ambulances);
};

// GET /api/ambulances/:id
const getAmbulanceById = async (req, res) => {
  const ambulance = await Ambulance.findById(req.params.id);
  if (!ambulance) return res.status(404).json({ message: 'Ambulance not found' });
  res.json(ambulance);
};

// POST /api/ambulances (admin)
const createAmbulance = async (req, res) => {
  try {
    const ambulance = await Ambulance.create(req.body);
    res.status(201).json(ambulance);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: 'Vehicle number already exists' });
    }
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: err.message });
    }
    throw err;
  }
};

// PUT /api/ambulances/:id (admin)
const updateAmbulance = async (req, res) => {
  try {
    const ambulance = await Ambulance.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!ambulance) return res.status(404).json({ message: 'Ambulance not found' });
    res.json(ambulance);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: 'Vehicle number already exists' });
    }
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: err.message });
    }
    throw err;
  }
};

// DELETE /api/ambulances/:id (admin)
const deleteAmbulance = async (req, res) => {
  const ambulance = await Ambulance.findByIdAndDelete(req.params.id);
  if (!ambulance) return res.status(404).json({ message: 'Ambulance not found' });
  res.json({ message: 'Ambulance deleted' });
};

// PATCH /api/ambulances/:id/status (crew, dispatcher)
const updateStatus = async (req, res) => {
  const { status } = req.body;
  if (!Ambulance.AMBULANCE_STATUSES.includes(status)) {
    return res.status(400).json({ message: 'Invalid status' });
  }
  const ambulance = await Ambulance.findByIdAndUpdate(
    req.params.id,
    { status },
    { new: true }
  );
  if (!ambulance) return res.status(404).json({ message: 'Ambulance not found' });
  res.json(ambulance);
};

// PATCH /api/ambulances/:id/traffic (crew, dispatcher)
const updateTraffic = async (req, res) => {
  const { isTrafficDelayed } = req.body;
  if (typeof isTrafficDelayed !== 'boolean') {
    return res.status(400).json({ message: 'isTrafficDelayed must be a boolean' });
  }
  const ambulance = await Ambulance.findByIdAndUpdate(
    req.params.id,
    { isTrafficDelayed },
    { new: true }
  );
  if (!ambulance) return res.status(404).json({ message: 'Ambulance not found' });
  res.json(ambulance);
};

module.exports = {
  getAmbulances,
  getAmbulanceById,
  createAmbulance,
  updateAmbulance,
  deleteAmbulance,
  updateStatus,
  updateTraffic,
};