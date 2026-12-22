const http = require('http');
const mongoose = require('mongoose');
const request = require('supertest');
const { io: connect } = require('socket.io-client');
const app = require('../src/app');
const { initSocket } = require('../src/config/socket');
const Incident = require('../src/modules/incidents/incident.model');
const { connectTestDb, closeTestDb } = require('./testDb');

// Integration test: real HTTP server, real WebSockets and real MongoDB
let server;
let io;
let url;
let clients = [];

const nextEvent = (socket, event) =>
  new Promise((resolve) => {
    socket.once(event, resolve);
  });

const joinAs = async (room) => {
  const socket = connect(url, { transports: ['websocket'], forceNew: true });
  clients.push(socket);
  await nextEvent(socket, 'connect');
  socket.emit('room:join', room);
  // Wait until the server has really put this client in the room
  while (!io.sockets.adapter.rooms.get(room)?.has(socket.id)) {
    await new Promise((resolve) => {
      setTimeout(resolve, 5);
    });
  }
  return socket;
};

const createIncident = async () => {
  const res = await request(url).post('/api/incidents').send({
    callerName: 'Nimal Perera',
    callerPhone: '0771234567',
    emergencyType: 'Accident',
    location: { lat: 6.9344, lng: 79.8428 },
  });
  return res.body;
};

beforeAll(async () => {
  await connectTestDb();
  server = http.createServer(app);
  io = initSocket(server);
  await new Promise((resolve) => {
    server.listen(0, resolve);
  });
  url = `http://localhost:${server.address().port}`;
});

afterEach(async () => {
  clients.forEach((socket) => socket.disconnect());
  clients = [];
  await Incident.deleteMany({});
});

afterAll(async () => {
  await io?.close();
  await closeTestDb();
});

describe('Incident real-time events', () => {
  it('shows a new incident to the dispatcher straight away', async () => {
    const dispatcher = await joinAs('dispatcher');
    const received = nextEvent(dispatcher, 'incident:created');
    const created = await createIncident();
    expect((await received).incident.trackingCode).toBe(created.trackingCode);
  });

  it('tells the caller when a dispatcher cancels, without personal data', async () => {
    const created = await createIncident();
    const caller = await joinAs(`incident:${created.trackingCode}`);
    const received = nextEvent(caller, 'incident:updated');
    await request(url)
      .patch(`/api/incidents/${created._id}`)
      .set('x-mock-role', 'dispatcher')
      .send({ status: 'Cancelled' });

    expect(await received).toEqual({
      incidentId: created._id,
      trackingCode: created.trackingCode,
      status: 'Cancelled',
    });
  });

  it('follows the crew: accept links the ambulance and On Scene moves on', async () => {
    const created = await createIncident();
    const ambulanceId = String(new mongoose.Types.ObjectId());
    const caller = await joinAs(`incident:${created.trackingCode}`);
    const crew = await joinAs(`crew:${ambulanceId}`);
    const send = (status) =>
      crew.emit('ambulance:statusUpdated', { incidentId: created._id, ambulanceId, status });

    let received = nextEvent(caller, 'incident:updated');
    send('Dispatched');
    expect((await received).status).toBe('En Route');

    received = nextEvent(caller, 'incident:updated');
    send('On Scene');
    expect((await received).status).toBe('On Scene');

    const saved = await Incident.findById(created._id);
    expect(saved.status).toBe('On Scene');
    expect(String(saved.assignedAmbulance)).toBe(ambulanceId);
  });

  it('ignores an ambulance that is not assigned to the incident', async () => {
    const created = await createIncident();
    const ambulanceId = String(new mongoose.Types.ObjectId());
    const otherId = String(new mongoose.Types.ObjectId());
    await Incident.findByIdAndUpdate(created._id, {
      status: 'En Route',
      assignedAmbulance: ambulanceId,
    });
    const caller = await joinAs(`incident:${created.trackingCode}`);
    const crew = await joinAs(`crew:${otherId}`);

    const update = nextEvent(caller, 'incident:updated');
    crew.emit('ambulance:statusUpdated', {
      incidentId: created._id,
      ambulanceId: otherId,
      status: 'On Scene',
    });
    crew.emit('ambulance:statusUpdated', {
      incidentId: created._id,
      ambulanceId,
      status: 'Transporting',
    });

    // The first update the caller sees comes from the right ambulance
    expect((await update).status).toBe('Transporting');
  });
});
