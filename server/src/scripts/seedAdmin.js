// Creates the first admin account. There is no public registration,
// so this is the only way to bootstrap the system.
//   Local:  npm run seed:admin
//   Docker: docker compose exec server npm run seed:admin
require('dotenv').config();
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const CrewMember = require('../modules/crew/crew.model');
const { hashPassword, isStrongEnough, MIN_PASSWORD_LENGTH } = require('../modules/crew/password');

const run = async () => {
  const email = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
  const password = process.env.ADMIN_PASSWORD;
  const fullName = process.env.ADMIN_NAME || 'System Admin';

  if (!email || !isStrongEnough(password)) {
    throw new Error(
      `Set ADMIN_EMAIL and ADMIN_PASSWORD (min ${MIN_PASSWORD_LENGTH} chars) in server/.env`
    );
  }

  await connectDB();
  const existing = await CrewMember.findOne({ email });
  if (existing) {
    console.log(`Admin already exists: ${email}`);
    return;
  }

  await CrewMember.create({
    fullName,
    email,
    passwordHash: await hashPassword(password),
    role: 'admin',
    staffRole: 'Admin',
    shiftStatus: 'On Duty',
  });
  console.log(`Admin created: ${email}`);
};

run()
  .catch((err) => {
    console.error('Seeding failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
