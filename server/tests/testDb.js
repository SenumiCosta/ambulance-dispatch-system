const os = require('os');
const mongoose = require('mongoose');

// CI sets MONGO_URI. On a laptop, start the project's database first:
//   docker compose up -d mongodb
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017';

// When MongoDB is not running, fail in seconds instead of waiting in every test
mongoose.set('bufferTimeoutMS', 500);

const connectTestDb = () =>
  mongoose.connect(MONGO_URI, {
    // Own database name, so clearing it can never touch development data
    dbName: 'ambulance_incidents_test',
    serverSelectionTimeoutMS: 4000,
    // The driver loads 'os' with a dynamic import(), which Jest does not support.
    // Without this the connection handshake is incomplete and MongoDB refuses it.
    runtimeAdapters: { os },
  });

const closeTestDb = async () => {
  if (mongoose.connection.readyState !== 1) return;
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
};

module.exports = { connectTestDb, closeTestDb };
