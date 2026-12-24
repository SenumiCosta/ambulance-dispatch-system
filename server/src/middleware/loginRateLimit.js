// Simple in-memory brute-force protection for the staff login endpoint.
// After MAX_FAILED_ATTEMPTS failed logins from one IP for one email,
// that pair is blocked until the window expires.

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 5;

const attempts = new Map(); // key -> { count, firstAttemptAt }

const keyFor = (req) => `${req.ip}|${String(req.body?.email || '').toLowerCase()}`;

const getEntry = (key, now) => {
  const entry = attempts.get(key);
  if (entry && now - entry.firstAttemptAt > WINDOW_MS) {
    attempts.delete(key);
    return undefined;
  }
  return entry;
};

const loginRateLimit = (req, res, next) => {
  const entry = getEntry(keyFor(req), Date.now());
  if (entry && entry.count >= MAX_FAILED_ATTEMPTS) {
    return res
      .status(429)
      .json({ message: 'Too many failed login attempts. Try again in 15 minutes.' });
  }
  return next();
};

const recordFailedLogin = (req) => {
  const now = Date.now();
  const key = keyFor(req);
  const entry = getEntry(key, now);
  if (entry) entry.count += 1;
  else attempts.set(key, { count: 1, firstAttemptAt: now });
};

const clearFailedLogins = (req) => attempts.delete(keyFor(req));

// Test helper
const resetLoginAttempts = () => attempts.clear();

module.exports = {
  loginRateLimit,
  recordFailedLogin,
  clearFailedLogins,
  resetLoginAttempts,
  MAX_FAILED_ATTEMPTS,
};
