const jwt = require('jsonwebtoken');
const CrewMember = require('../modules/crew/crew.model');

const TOKEN_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '8h'; // one shift

const getSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not configured');
  return secret;
};

// Creates the JWT returned by POST /api/crew/login
const signToken = (user) =>
  jwt.sign({ sub: String(user._id), role: user.role }, getSecret(), {
    expiresIn: TOKEN_EXPIRES_IN,
  });

// Authentication: checks "Authorization: Bearer <token>" and loads the staff member.
// The user is re-loaded from the database so a deleted account cannot keep using an old token.
const protect = async (req, res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ message: 'Not authenticated' });
  }

  let payload;
  try {
    payload = jwt.verify(token, getSecret());
  } catch {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }

  try {
    const user = await CrewMember.findById(payload.sub);
    if (!user) return res.status(401).json({ message: 'Account no longer exists' });
    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
};

// Authorisation: allows the request only for the listed roles (RBAC).
// Must run after protect. With no roles given, any logged-in staff member passes.
const authorize =
  (...allowedRoles) =>
  (req, res, next) => {
    if (!req.user) return res.status(401).json({ message: 'Not authenticated' });
    if (allowedRoles.length && !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Forbidden: insufficient role' });
    }
    return next();
  };

// Drop-in replacement for the temporary mockAuth.requireRole used by other modules:
//   router.post('/', requireRole('admin'), ctrl.create)
const requireRole = (...allowedRoles) => [protect, authorize(...allowedRoles)];

module.exports = { protect, authorize, requireRole, signToken };
