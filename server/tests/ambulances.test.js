const request = require('supertest');

// Mock the Mongoose model so tests need no real database
jest.mock('../src/modules/ambulances/ambulance.model', () => {
  const model = {
    find: jest.fn(),
    findById: jest.fn(),
    create: jest.fn(),
    findByIdAndUpdate: jest.fn(),
    findByIdAndDelete: jest.fn(),
  };
  model.AMBULANCE_STATUSES = [
    'Available',
    'Dispatched',
    'On Scene',
    'Transporting',
    'Maintenance',
  ];
  return model;
});

const Ambulance = require('../src/modules/ambulances/ambulance.model');
const app = require('../src/app');

const sample = {
  _id: '65f000000000000000000001',
  vehicleNumber: 'WP-NA-1990',
  status: 'Available',
  isTrafficDelayed: false,
  medicalSupplies: [{ name: 'Oxygen Cylinder', quantity: 2, unit: 'pcs' }],
};

describe('Ambulances API', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('Authentication / RBAC', () => {
    it('returns 401 when no role header is sent', async () => {
      const res = await request(app).get('/api/ambulances');
      expect(res.statusCode).toBe(401);
    });

    it('returns 403 when a crew member tries to create an ambulance', async () => {
      const res = await request(app)
        .post('/api/ambulances')
        .set('x-mock-role', 'crew')
        .send({ vehicleNumber: 'WP-NA-1' });
      expect(res.statusCode).toBe(403);
      expect(Ambulance.create).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/ambulances', () => {
    it('returns the list of ambulances for any staff role', async () => {
      Ambulance.find.mockReturnValue({ sort: jest.fn().mockResolvedValue([sample]) });
      const res = await request(app).get('/api/ambulances').set('x-mock-role', 'dispatcher');
      expect(res.statusCode).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].vehicleNumber).toBe('WP-NA-1990');
    });
  });

  describe('GET /api/ambulances/:id', () => {
    it('returns 404 when the ambulance does not exist', async () => {
      Ambulance.findById.mockResolvedValue(null);
      const res = await request(app)
        .get('/api/ambulances/65f000000000000000000099')
        .set('x-mock-role', 'crew');
      expect(res.statusCode).toBe(404);
    });
  });

  describe('POST /api/ambulances', () => {
    it('lets an admin create an ambulance', async () => {
      Ambulance.create.mockResolvedValue(sample);
      const res = await request(app)
        .post('/api/ambulances')
        .set('x-mock-role', 'admin')
        .send({ vehicleNumber: 'WP-NA-1990' });
      expect(res.statusCode).toBe(201);
      expect(res.body.vehicleNumber).toBe('WP-NA-1990');
    });

    it('returns 409 for a duplicate vehicle number', async () => {
      Ambulance.create.mockRejectedValue({ code: 11000 });
      const res = await request(app)
        .post('/api/ambulances')
        .set('x-mock-role', 'admin')
        .send({ vehicleNumber: 'WP-NA-1990' });
      expect(res.statusCode).toBe(409);
    });
  });

  describe('PATCH /api/ambulances/:id/status', () => {
    it('rejects an invalid status with 400', async () => {
      const res = await request(app)
        .patch('/api/ambulances/65f000000000000000000001/status')
        .set('x-mock-role', 'crew')
        .send({ status: 'Flying' });
      expect(res.statusCode).toBe(400);
      expect(Ambulance.findByIdAndUpdate).not.toHaveBeenCalled();
    });

    it('lets a crew member update to a valid status', async () => {
      Ambulance.findByIdAndUpdate.mockResolvedValue({ ...sample, status: 'On Scene' });
      const res = await request(app)
        .patch('/api/ambulances/65f000000000000000000001/status')
        .set('x-mock-role', 'crew')
        .send({ status: 'On Scene' });
      expect(res.statusCode).toBe(200);
      expect(res.body.status).toBe('On Scene');
    });
  });

  describe('PATCH /api/ambulances/:id/traffic', () => {
    it('rejects a non-boolean value with 400', async () => {
      const res = await request(app)
        .patch('/api/ambulances/65f000000000000000000001/traffic')
        .set('x-mock-role', 'crew')
        .send({ isTrafficDelayed: 'yes' });
      expect(res.statusCode).toBe(400);
    });

    it('toggles the Stuck in Traffic flag', async () => {
      Ambulance.findByIdAndUpdate.mockResolvedValue({ ...sample, isTrafficDelayed: true });
      const res = await request(app)
        .patch('/api/ambulances/65f000000000000000000001/traffic')
        .set('x-mock-role', 'crew')
        .send({ isTrafficDelayed: true });
      expect(res.statusCode).toBe(200);
      expect(res.body.isTrafficDelayed).toBe(true);
    });
  });

  describe('DELETE /api/ambulances/:id', () => {
    it('lets an admin delete an ambulance', async () => {
      Ambulance.findByIdAndDelete.mockResolvedValue(sample);
      const res = await request(app)
        .delete('/api/ambulances/65f000000000000000000001')
        .set('x-mock-role', 'admin');
      expect(res.statusCode).toBe(200);
    });
  });
});