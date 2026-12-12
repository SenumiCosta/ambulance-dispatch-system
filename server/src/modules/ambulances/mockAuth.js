// TEMPORARY: replace with Member 3's JWT/RBAC middleware when ready.
// Send header  x-mock-role: admin | dispatcher | crew | hospital
const requireRole = (...allowedRoles) => (req, res, next) => {
  const role = req.headers['x-mock-role'];
  if (!role) return res.status(401).json({ message: 'Not authenticated' });
  if (allowedRoles.length && !allowedRoles.includes(role)) {
    return res.status(403).json({ message: 'Forbidden' });
  }
  req.user = { role };
  next();
};

module.exports = { requireRole };