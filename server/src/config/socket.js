const { Server } = require('socket.io');
const { registerAmbulanceSocket } = require('../modules/ambulances/ambulance.socket');
const { registerIncidentSocket } = require('../modules/incidents/incident.socket');

let io;

const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || 'http://localhost:5173',
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    },
  });

  io.on('connection', (socket) => {
    console.log(`Socket connected: ${socket.id}`);

    // Role rooms: 'dispatcher', 'crew:<id>', 'hospital:<id>', 'incident:<trackingCode>'
    socket.on('room:join', (roomName) => {
      socket.join(roomName);
    });

    registerAmbulanceSocket(io, socket);
    registerIncidentSocket(io, socket);

    socket.on('disconnect', () => {
      console.log(`Socket disconnected: ${socket.id}`);
    });
  });

  return io;
};

const getIO = () => {
  if (!io) throw new Error('Socket.io not initialized');
  return io;
};

module.exports = { initSocket, getIO };