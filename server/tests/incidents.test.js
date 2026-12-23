const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../src/app');
const Incident = require('../src/modules/incidents/incident.model');
const Ambulance = require('../src/modules/ambulances/ambulance.model');
const { connectTestDb, closeTestDb } = require('./testDb');

const validRequest = {
  callerName: 'Nimal Perera',
  callerPhone: '077-123 4567',
  emergencyType: 'Cardiac',
  location: { lat: 6.9344, lng: 79.8428, address: 'Fort, Colombo' },
};

const create = (body = {}) =>
  request(app).post('/api/incidents').send({ ...validRequest, ...body });

const as = (role) => ({ 'x-mock-role': role });

beforeAll(async () => {
  await connectTestDb();
  await Incident.init(); // wait for the unique index
});
afterEach(async () => {
  await Incident.deleteMany({});
  await Ambulance.deleteMany({});
});
afterAll(closeTestDb);

describe('POST /api/incidents', () => {
  it('lets a caller request help without logging in', async () => {
    const res = await create();

    expect(res.statusCode).toBe(201);
    expect(res.body.trackingCode).toMatch(/^EMG-/);
    expect(res.body.status).toBe('Pending');
    expect(res.body.priority).toBe('Critical');
    expect(res.body.callerPhone).toBe('0771234567');
    expect(await Incident.countDocuments()).toBe(1);
  });

  it('ignores fields the public must not control', async () => {
    const res = await create({
      emergencyType: 'Other',
      status: 'Completed',
      priority: 'Critical',
      trackingCode: 'EMG-HACKED',
      assignedAmbulance: new mongoose.Types.ObjectId(),
    });

    expect(res.body.status).toBe('Pending');
    expect(res.body.priority).toBe('Medium');
    expect(res.body.trackingCode).not.toBe('EMG-HACKED');
    expect(res.body.assignedAmbulance).toBeNull();
  });

  it.each([
    ['no name', { callerName: undefined }],
    ['a bad phone number', { callerPhone: 'abc' }],
    ['an unknown type', { emergencyType: 'Headache' }],
    ['no location', { location: undefined }],
    ['a latitude out of range', { location: { lat: 200, lng: 79 } }],
    ['a location that is not an object', { location: 'Colombo' }],
  ])('rejects %s with 400', async (_name, change) => {
    const res = await create(change);
    expect(res.statusCode).toBe(400);
    expect(await Incident.countDocuments()).toBe(0);
  });

  it('returns 400 when there is no body', async () => {
    const res = await request(app).post('/api/incidents');
    expect(res.statusCode).toBe(400);
  });

  it('draws a new code when the first one is already taken', async () => {
    const first = await create();
    const realCreate = Incident.create.bind(Incident);
    const spy = jest
      .spyOn(Incident, 'create')
      .mockImplementationOnce((fields) =>
        realCreate({ ...fields, trackingCode: first.body.trackingCode })
      );

    const second = await create();
    const attempts = spy.mock.calls.length;
    spy.mockRestore();

    expect(attempts).toBe(2);
    expect(second.statusCode).toBe(201);
    expect(second.body.trackingCode).not.toBe(first.body.trackingCode);
  });
});

describe('GET /api/incidents/track/:trackingCode', () => {
  it('returns the incident but never the caller name or phone', async () => {
    const { body } = await create();
    const res = await request(app).get(`/api/incidents/track/${body.trackingCode.toLowerCase()}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.location.lat).toBe(6.9344);
    expect(res.body).not.toHaveProperty('callerName');
    expect(res.body).not.toHaveProperty('callerPhone');
  });

  it('keeps the caller notes for staff but off the tracking page', async () => {
    const { body } = await create({ notes: '  Chest pain near the bus stand  ' });
    expect(body.notes).toBe('Chest pain near the bus stand');

    const res = await request(app).get(`/api/incidents/track/${body.trackingCode}`);
    expect(res.body).not.toHaveProperty('notes');
  });

  it('includes the assigned ambulance', async () => {
    const { body } = await create();
    const ambulance = await Ambulance.create({ vehicleNumber: 'WP-NA-1990' });
    await Incident.findByIdAndUpdate(body._id, { assignedAmbulance: ambulance._id });

    const res = await request(app).get(`/api/incidents/track/${body.trackingCode}`);
    expect(res.body.assignedAmbulance.vehicleNumber).toBe('WP-NA-1990');
  });

  it('returns 404 for an unknown code', async () => {
    const res = await request(app).get('/api/incidents/track/EMG-NOPE22');
    expect(res.statusCode).toBe(404);
  });
});

describe('Staff routes', () => {
  it('rejects requests without a role', async () => {
    const { body } = await create();
    const url = `/api/incidents/${body._id}`;
    const results = await Promise.all([
      request(app).get('/api/incidents'),
      request(app).get(url),
      request(app).patch(url).send({ priority: 'High' }),
      request(app).delete(url),
    ]);
    expect(results.map((r) => r.statusCode)).toEqual([401, 401, 401, 401]);
  });

  it('lists incidents newest first and filters by status', async () => {
    const older = await create({ callerName: 'Older' });
    await create({ callerName: 'Newer' });
    await Incident.findByIdAndUpdate(older.body._id, { status: 'Assigned' });

    const all = await request(app).get('/api/incidents').set(as('dispatcher'));
    expect(all.body.map((i) => i.callerName)).toEqual(['Newer', 'Older']);

    const assigned = await request(app)
      .get('/api/incidents?status=Assigned')
      .set(as('dispatcher'));
    expect(assigned.body.map((i) => i.callerName)).toEqual(['Older']);

    const bad = await request(app).get('/api/incidents?status=Nope').set(as('dispatcher'));
    expect(bad.statusCode).toBe(400);
  });

  it('reads one incident with the caller details', async () => {
    const { body } = await create();
    const res = await request(app).get(`/api/incidents/${body._id}`).set(as('crew'));
    expect(res.body.callerPhone).toBe('0771234567');
  });

  it('updates allowed fields and saves them', async () => {
    const { body } = await create();
    const res = await request(app)
      .patch(`/api/incidents/${body._id}`)
      .set(as('dispatcher'))
      .send({ status: 'Assigned', priority: 'Medium', trackingCode: 'EMG-HACKED' });

    expect(res.statusCode).toBe(200);
    const saved = await Incident.findById(body._id);
    expect(saved.status).toBe('Assigned');
    expect(saved.priority).toBe('Medium');
    expect(saved.trackingCode).toBe(body.trackingCode);
  });

  it('records when each status began, for the timeline', async () => {
    const { body } = await create();
    expect(body.statusHistory.map((step) => step.status)).toEqual(['Pending']);

    await request(app).patch(`/api/incidents/${body._id}`).set(as('dispatcher')).send({ status: 'Assigned' });
    await request(app).patch(`/api/incidents/${body._id}`).set(as('dispatcher')).send({ priority: 'High' });

    const res = await request(app).get(`/api/incidents/track/${body.trackingCode}`);
    expect(res.body.statusHistory.map((step) => step.status)).toEqual(['Pending', 'Assigned']);
    expect(Date.parse(res.body.statusHistory[1].at)).not.toBeNaN();
  });

  it('refuses a status that goes backwards', async () => {
    const { body } = await create();
    await Incident.findByIdAndUpdate(body._id, { status: 'Completed' });
    const res = await request(app)
      .patch(`/api/incidents/${body._id}`)
      .set(as('dispatcher'))
      .send({ status: 'Pending' });
    expect(res.statusCode).toBe(409);
  });

  it.each([
    ['an unknown status', { status: 'Flying' }],
    ['a bad ambulance ID', { assignedAmbulance: 'abc' }],
    ['nothing to change', {}],
  ])('rejects an update with %s', async (_name, change) => {
    const { body } = await create();
    const res = await request(app)
      .patch(`/api/incidents/${body._id}`)
      .set(as('dispatcher'))
      .send(change);
    expect(res.statusCode).toBe(400);
  });

  it('deletes an incident', async () => {
    const { body } = await create();
    const url = `/api/incidents/${body._id}`;
    expect((await request(app).delete(url).set(as('admin'))).statusCode).toBe(200);
    expect((await request(app).delete(url).set(as('admin'))).statusCode).toBe(404);
  });

  it('returns 400 for a malformed ID', async () => {
    const res = await request(app).get('/api/incidents/abc').set(as('admin'));
    expect(res.statusCode).toBe(400);
  });
});
