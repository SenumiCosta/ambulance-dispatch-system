const request = require('supertest');

// Mock the Mongoose model so these tests need no real database
jest.mock('../src/modules/hospitals/hospital.model', () => {
  const model = {
    find: jest.fn(),
    findById: jest.fn(),
    create: jest.fn(),
    findByIdAndUpdate: jest.fn(),
    findByIdAndDelete: jest.fn(),
  };
  model.ETU_LOAD_STATUSES = ['Normal', 'Busy', 'Critical'];
  return model;
});

const Hospital = require('../src/modules/hospitals/hospital.model');
const app = require('../src/app');

const VALID_ID = '65f000000000000000000010';

const sample = {
  _id: VALID_ID,
  name: 'Test Hospital',
  location: { lat: 6.9, lng: 79.86, address: 'Colombo' },
  emergencyHotline: '0110000000',
  capabilities: ['General ETU', 'Trauma'],
  etuLoadStatus: 'Normal',
};

describe('Hospitals API', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('GET /api/hospitals', () => {
    it('returns the list of hospitals without needing a login', async () => {
      Hospital.find.mockReturnValue({ sort: jest.fn().mockResolvedValue([sample]) });
      const res = await request(app).get('/api/hospitals');
      expect(res.statusCode).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].name).toBe('Test Hospital');
    });

    it('filters by capability and ETU load status', async () => {
      Hospital.find.mockReturnValue({ sort: jest.fn().mockResolvedValue([sample]) });
      await request(app).get('/api/hospitals?capability=Trauma&etuLoadStatus=Normal');
      expect(Hospital.find).toHaveBeenCalledWith({
        capabilities: 'Trauma',
        etuLoadStatus: 'Normal',
      });
    });
  });

  describe('GET /api/hospitals/:id', () => {
    it('returns one hospital', async () => {
      Hospital.findById.mockResolvedValue(sample);
      const res = await request(app).get(`/api/hospitals/${VALID_ID}`);
      expect(res.statusCode).toBe(200);
      expect(res.body.name).toBe('Test Hospital');
    });

    it('returns 404 when the hospital does not exist', async () => {
      Hospital.findById.mockResolvedValue(null);
      const res = await request(app).get(`/api/hospitals/${VALID_ID}`);
      expect(res.statusCode).toBe(404);
    });

    it('returns 400 for an invalid id', async () => {
      const res = await request(app).get('/api/hospitals/not-an-id');
      expect(res.statusCode).toBe(400);
      expect(Hospital.findById).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/hospitals', () => {
    it('returns 401 when no role header is sent', async () => {
      const res = await request(app).post('/api/hospitals').send(sample);
      expect(res.statusCode).toBe(401);
    });

    it('returns 403 when a non-admin tries to create a hospital', async () => {
      const res = await request(app)
        .post('/api/hospitals')
        .set('x-mock-role', 'crew')
        .send(sample);
      expect(res.statusCode).toBe(403);
      expect(Hospital.create).not.toHaveBeenCalled();
    });

    it('creates a hospital as admin', async () => {
      Hospital.create.mockResolvedValue(sample);
      const res = await request(app)
        .post('/api/hospitals')
        .set('x-mock-role', 'admin')
        .send(sample);
      expect(res.statusCode).toBe(201);
      expect(res.body.name).toBe('Test Hospital');
    });

    it('returns 400 when Mongoose validation fails', async () => {
      const err = new Error('Hospital name is required');
      err.name = 'ValidationError';
      Hospital.create.mockRejectedValue(err);
      const res = await request(app)
        .post('/api/hospitals')
        .set('x-mock-role', 'admin')
        .send({});
      expect(res.statusCode).toBe(400);
    });
  });

  describe('PUT /api/hospitals/:id', () => {
    it('updates a hospital as admin', async () => {
      Hospital.findByIdAndUpdate.mockResolvedValue({ ...sample, name: 'Renamed' });
      const res = await request(app)
        .put(`/api/hospitals/${VALID_ID}`)
        .set('x-mock-role', 'admin')
        .send({ name: 'Renamed' });
      expect(res.statusCode).toBe(200);
      expect(res.body.name).toBe('Renamed');
    });

    it('returns 404 when updating a hospital that does not exist', async () => {
      Hospital.findByIdAndUpdate.mockResolvedValue(null);
      const res = await request(app)
        .put(`/api/hospitals/${VALID_ID}`)
        .set('x-mock-role', 'admin')
        .send({ name: 'Renamed' });
      expect(res.statusCode).toBe(404);
    });
  });

  describe('DELETE /api/hospitals/:id', () => {
    it('returns 403 for a dispatcher', async () => {
      const res = await request(app)
        .delete(`/api/hospitals/${VALID_ID}`)
        .set('x-mock-role', 'dispatcher');
      expect(res.statusCode).toBe(403);
      expect(Hospital.findByIdAndDelete).not.toHaveBeenCalled();
    });

    it('deletes a hospital as admin', async () => {
      Hospital.findByIdAndDelete.mockResolvedValue(sample);
      const res = await request(app)
        .delete(`/api/hospitals/${VALID_ID}`)
        .set('x-mock-role', 'admin');
      expect(res.statusCode).toBe(200);
      expect(res.body.message).toBe('Hospital deleted');
    });
  });

  describe('PATCH /api/hospitals/:id/etu-status', () => {
    it('returns 403 when the role is not hospital', async () => {
      const res = await request(app)
        .patch(`/api/hospitals/${VALID_ID}/etu-status`)
        .set('x-mock-role', 'crew')
        .send({ etuLoadStatus: 'Busy' });
      expect(res.statusCode).toBe(403);
    });

    it('rejects an invalid ETU load status', async () => {
      const res = await request(app)
        .patch(`/api/hospitals/${VALID_ID}/etu-status`)
        .set('x-mock-role', 'hospital')
        .send({ etuLoadStatus: 'Overflowing' });
      expect(res.statusCode).toBe(400);
      expect(Hospital.findByIdAndUpdate).not.toHaveBeenCalled();
    });

    it('updates the ETU load status as hospital staff', async () => {
      Hospital.findByIdAndUpdate.mockResolvedValue({ ...sample, etuLoadStatus: 'Busy' });
      const res = await request(app)
        .patch(`/api/hospitals/${VALID_ID}/etu-status`)
        .set('x-mock-role', 'hospital')
        .send({ etuLoadStatus: 'Busy' });
      expect(res.statusCode).toBe(200);
      expect(res.body.etuLoadStatus).toBe('Busy');
    });
  });
});