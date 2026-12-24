const bcrypt = require('bcryptjs');

const SALT_ROUNDS = 10;
const MIN_PASSWORD_LENGTH = 8;

// Pre-computed hash used when the email is unknown, so a failed login takes
// the same time whether or not the account exists (prevents user enumeration).
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', SALT_ROUNDS);

const hashPassword = (plain) => bcrypt.hash(plain, SALT_ROUNDS);

const verifyPassword = (plain, hash) => bcrypt.compare(plain, hash || DUMMY_HASH);

const isStrongEnough = (plain) =>
  typeof plain === 'string' && plain.length >= MIN_PASSWORD_LENGTH;

module.exports = { hashPassword, verifyPassword, isStrongEnough, MIN_PASSWORD_LENGTH };
