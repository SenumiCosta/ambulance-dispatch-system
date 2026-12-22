const request = require('supertest');

// Fake the database models and Socket.io, so no real server is needed
jest.mock('../src/modules/hospitals/hospital.model', () => ({ findById: jest.fn() }));
jest.mock('../src/modules/incidents/incident.model', () => ({ findById: jest.fn() }));
const mockEmit = jest.fn();
const mockIO = { to: jest.fn(() => mockIO), emit: mockEmit };
jest.mock('../src/config/socket', () => ({ getIO: () => mockIO }));

const Hospital = require('../src/modules/hospitals/hospital.model');
const Incident = require('../src/modules/incidents/incident.model');
const app = require('../src/app');

const HOSPITAL = '65f000000000000000000010';
const INCIDENT = '65f000000000000000000020';

const incidentWith = (extra) => ({
  _id: INCIDENT, trackingCode: 'EMG-ABC234', status: 'Transporting',
  assignedAmbulance: 'amb1', destinationHospital: null, save: jest.fn(), ...extra,
});
const post = (action, role = 'hospital') =>
  request(app).post(`/api/hospitals/${HOSPITAL}/${action}`).set('x-mock-role', role).send({ incidentId: INCIDENT });

beforeEach(() => {
  jest.clearAllMocks();
  Hospital.findById.mockResolvedValue({ _id: HOSPITAL, name: 'Test Hospital' });
});

it('etu-ready tells the dispatcher and crew', async () => {
  Incident.findById.mockResolvedValue(incidentWith());
  const res = await post('etu-ready');
  expect(res.statusCode).toBe(200);
  expect(mockIO.to).toHaveBeenCalledWith(['dispatcher', 'crew:amb1']);
  expect(mockEmit).toHaveBeenCalledWith('hospital:etuReady', expect.objectContaining({ hospitalName: 'Test Hospital' }));
});

it('handover completes the incident and tells the caller', async () => {
  const incident = incidentWith();
  Incident.findById.mockResolvedValue(incident);
  const res = await post('handover');
  expect(res.statusCode).toBe(200);
  expect(incident.status).toBe('Completed');
  expect(incident.save).toHaveBeenCalled();
  expect(mockIO.to).toHaveBeenCalledWith(['dispatcher', 'crew:amb1', 'incident:EMG-ABC234']);
});

it.each([
  ['the patient is not on board yet', { status: 'Assigned' }],
  ['the incident is closed', { status: 'Completed' }],
  ['another hospital is the destination', { destinationHospital: 'other' }],
])('refuses handover when %s', async (_, extra) => {
  Incident.findById.mockResolvedValue(incidentWith(extra));
  const res = await post('handover');
  expect(res.statusCode).toBe(409);
  expect(mockEmit).not.toHaveBeenCalled();
});

it('returns 404 for an unknown incident', async () => {
  Incident.findById.mockResolvedValue(null);
  expect((await post('etu-ready')).statusCode).toBe(404);
});

it('blocks other roles', async () => {
  expect((await post('handover', 'crew')).statusCode).toBe(403);
});
