const mongoose = require('mongoose');
const CrewMember = require('./crew.model');
const { hashPassword, verifyPassword } = require('./password');
const { UPDATABLE_FIELDS, REGISTER_FIELDS, pick, normalise, validateStaff } = require('./crew.validation');
const { signToken } = require('../../middleware/auth');
const { recordFailedLogin, clearFailedLogins } = require('../../middleware/loginRateLimit');

const POPULATE_AMBULANCE = ['assignedAmbulance', 'vehicleNumber status'];
const POPULATE_HOSPITAL = ['assignedHospital', 'name'];

const handleWriteError = (err, res) => {
  if (err.code === 11000) return res.status(409).json({ message: 'Email is already registered' });
  if (err.name === 'ValidationError' || err.name === 'CastError') {
    return res.status(400).json({ message: err.message });
  }
  throw err;
};

const invalidId = (id) => !mongoose.isValidObjectId(id);

// POST /api/crew/login (public, staff only)
const login = async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required' });
  }

  const user = await CrewMember.findOne({ email: String(email).toLowerCase().trim() }).select(
    '+passwordHash'
  );
  // verifyPassword runs even when the user is missing, so timing does not reveal valid emails
  const passwordOk = await verifyPassword(String(password), user?.passwordHash);

  if (!user || !passwordOk) {
    recordFailedLogin(req);
    // Same message for both cases (no user enumeration)
    return res.status(401).json({ message: 'Invalid email or password' });
  }

  clearFailedLogins(req);
  const token = signToken(user);
  return res.json({ token, user: user.toJSON() });
};

// GET /api/crew/me (any logged-in staff) - used by the client to restore a session
const getMe = async (req, res) => res.json(req.user);

// POST /api/crew/register (admin only)
const register = async (req, res) => {
  const data = normalise(pick(req.body, REGISTER_FIELDS));
  const error = validateStaff(data, { requirePassword: true });
  if (error) return res.status(400).json({ message: error });

  try {
    const { password, ...fields } = data;
    const created = await CrewMember.create({
      ...fields,
      passwordHash: await hashPassword(password),
    });
    return res.status(201).json(created);
  } catch (err) {
    return handleWriteError(err, res);
  }
};

// GET /api/crew (admin, dispatcher) - optional filters: ?role=crew&shiftStatus=On Duty
const getCrewMembers = async (req, res) => {
  const filter = {};
  if (req.query.role) filter.role = String(req.query.role);
  if (req.query.shiftStatus) filter.shiftStatus = String(req.query.shiftStatus);
  if (req.query.assignedAmbulance && !invalidId(req.query.assignedAmbulance)) {
    filter.assignedAmbulance = req.query.assignedAmbulance;
  }

  const members = await CrewMember.find(filter)
    .populate(...POPULATE_AMBULANCE)
    .populate(...POPULATE_HOSPITAL)
    .sort({ fullName: 1 });
  return res.json(members);
};

// GET /api/crew/:id (admin, dispatcher)
const getCrewMemberById = async (req, res) => {
  if (invalidId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
  const member = await CrewMember.findById(req.params.id)
    .populate(...POPULATE_AMBULANCE)
    .populate(...POPULATE_HOSPITAL);
  if (!member) return res.status(404).json({ message: 'Staff member not found' });
  return res.json(member);
};

// PUT /api/crew/:id (admin: all fields, dispatcher: shift + ambulance only)
const updateCrewMember = async (req, res) => {
  const { id } = req.params;
  if (invalidId(id)) return res.status(400).json({ message: 'Invalid id' });

  const updates = pick(req.body, UPDATABLE_FIELDS[req.user.role] || []);
  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ message: 'No updatable fields provided for your role' });
  }

  const existing = await CrewMember.findById(id);
  if (!existing) return res.status(404).json({ message: 'Staff member not found' });

  if (req.user.role === 'dispatcher' && existing.role !== 'crew') {
    return res.status(403).json({ message: 'Dispatchers can only update ambulance crew' });
  }
  const roleChanged = updates.role !== undefined && updates.role !== existing.role;
  if (roleChanged && String(existing._id) === String(req.user._id)) {
    return res.status(400).json({ message: 'You cannot change your own role' });
  }

  // Validate the record as it will look after the update.
  // A new role gets its default job title unless one was sent.
  const current = existing.toObject();
  if (roleChanged && !updates.staffRole) delete current.staffRole;
  const merged = normalise({ ...current, ...updates });
  const error = validateStaff(merged);
  if (error) return res.status(400).json({ message: error });

  const { password, ...fields } = pick(merged, [
    ...Object.keys(updates),
    'staffRole',
    'assignedAmbulance',
    'assignedHospital',
  ]);
  if (password !== undefined) fields.passwordHash = await hashPassword(password);

  try {
    const updated = await CrewMember.findByIdAndUpdate(id, fields, {
      new: true,
      runValidators: true,
    })
      .populate(...POPULATE_AMBULANCE)
      .populate(...POPULATE_HOSPITAL);
    if (!updated) return res.status(404).json({ message: 'Staff member not found' });
    return res.json(updated);
  } catch (err) {
    return handleWriteError(err, res);
  }
};

// DELETE /api/crew/:id (admin, dispatcher)
const deleteCrewMember = async (req, res) => {
  const { id } = req.params;
  if (invalidId(id)) return res.status(400).json({ message: 'Invalid id' });
  if (String(id) === String(req.user._id)) {
    return res.status(400).json({ message: 'You cannot delete your own account' });
  }

  const existing = await CrewMember.findById(id);
  if (!existing) return res.status(404).json({ message: 'Staff member not found' });
  if (req.user.role === 'dispatcher' && existing.role !== 'crew') {
    return res.status(403).json({ message: 'Dispatchers can only remove ambulance crew' });
  }

  await CrewMember.findByIdAndDelete(id);
  return res.json({ message: 'Staff member deleted' });
};

module.exports = {
  login,
  getMe,
  register,
  getCrewMembers,
  getCrewMemberById,
  updateCrewMember,
  deleteCrewMember,
};
