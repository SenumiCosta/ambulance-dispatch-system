const request = require('supertest');
const app = require('../src/app');
const DispatchLog = require('../src/modules/dispatchLogs/dispatchLog.model');

jest.mock('../src/modules/dispatchLogs/dispatchLog.model');

describe('Dispatch Logs API (/api/dispatch-logs)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('GET /api/dispatch-logs returns 200 and list of logs', async () => {
    const mockLogs = [{ _id: 'log1', actionType: 'Assigned', reason: 'Nearest unit' }];
    DispatchLog.find.mockReturnValue({
      sort: jest.fn().mockResolvedValue(mockLogs),
    });

    const res = await request(app).get('/api/dispatch-logs');

    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].actionType).toBe('Assigned');
  });

  it('POST /api/dispatch-logs/assign returns 400 when required fields are missing', async () => {
    const res = await request(app).post('/api/dispatch-logs/assign').send({
      incident: 'inc1',
    });

    expect(res.statusCode).toBe(400);
    expect(DispatchLog.create).not.toHaveBeenCalled();
  });

  it('POST /api/dispatch-logs/assign returns 201 on valid payload', async () => {
    const createdLog = {
      _id: 'log2',
      incident: 'inc1',
      ambulance: 'amb1',
      dispatcher: 'disp1',
      actionType: 'Assigned',
    };
    DispatchLog.create.mockResolvedValue(createdLog);

    const res = await request(app).post('/api/dispatch-logs/assign').send({
      incident: 'inc1',
      ambulance: 'amb1',
      dispatcher: 'disp1',
      trackingCode: 'EMG-1001',
    });

    expect(res.statusCode).toBe(201);
    expect(res.body.actionType).toBe('Assigned');
  });

  it('POST /api/dispatch-logs/reassign returns 400 when previousAmbulance is missing', async () => {
    const res = await request(app).post('/api/dispatch-logs/reassign').send({
      incident: 'inc1',
      ambulance: 'amb2',
      dispatcher: 'disp1',
    });

    expect(res.statusCode).toBe(400);
  });

  it('GET /api/dispatch-logs/:id returns 404 when log does not exist', async () => {
    DispatchLog.findById.mockResolvedValue(null);

    const res = await request(app).get('/api/dispatch-logs/nonexistent123');

    expect(res.statusCode).toBe(404);
  });
});