const request = require('supertest');
const app = require('../src/app');
const DispatchLog = require('../src/modules/dispatchLogs/dispatchLog.model');
const Ambulance = require('../src/modules/ambulances/ambulance.model');
const Incident = require('../src/modules/incidents/incident.model');

jest.mock('../src/modules/dispatchLogs/dispatchLog.model');
jest.mock('../src/modules/ambulances/ambulance.model');
jest.mock('../src/modules/incidents/incident.model');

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

  it('POST /api/dispatch-logs/nearest returns closest available ambulance', async () => {
    Ambulance.find.mockResolvedValue([
      { _id: 'amb-far', vehicleNumber: 'WP-02', status: 'Available', currentLocation: { lat: 6.8511, lng: 79.8659 } },
      { _id: 'amb-near', vehicleNumber: 'WP-01', status: 'Available', currentLocation: { lat: 6.9147, lng: 79.8778 } },
    ]);

    const res = await request(app)
      .post('/api/dispatch-logs/nearest')
      .send({ lat: 6.9344, lng: 79.8428 });

    expect(res.statusCode).toBe(200);
    expect(res.body.ambulance._id).toBe('amb-near');
    expect(res.body.etaMinutes).toBeGreaterThanOrEqual(1);
  });

  it('POST /api/dispatch-logs/assign returns 400 when required fields are missing', async () => {
    const res = await request(app).post('/api/dispatch-logs/assign').send({
      incident: 'inc1',
    });

    expect(res.statusCode).toBe(400);
    expect(DispatchLog.create).not.toHaveBeenCalled();
  });

  it('POST /api/dispatch-logs/assign syncs Ambulance & Incident and returns 201', async () => {
    const createdLog = {
      _id: 'log2',
      incident: 'inc1',
      ambulance: 'amb1',
      dispatcher: 'disp1',
      actionType: 'Assigned',
    };
    DispatchLog.create.mockResolvedValue(createdLog);
    Ambulance.findByIdAndUpdate.mockResolvedValue({ _id: 'amb1', status: 'Dispatched' });
    Incident.findByIdAndUpdate.mockResolvedValue({ _id: 'inc1', trackingCode: 'EMG-1001' });

    const res = await request(app).post('/api/dispatch-logs/assign').send({
      incident: 'inc1',
      ambulance: 'amb1',
      dispatcher: 'disp1',
    });

    expect(res.statusCode).toBe(201);
    expect(Ambulance.findByIdAndUpdate).toHaveBeenCalledWith('amb1', {
      status: 'Dispatched',
      isTrafficDelayed: false,
    });
    expect(Incident.findByIdAndUpdate).toHaveBeenCalledWith(
      'inc1',
      { status: 'Assigned', assignedAmbulance: 'amb1' },
      { new: true }
    );
  });

  it('POST /api/dispatch-logs/reassign frees previous ambulance and dispatches new one', async () => {
    DispatchLog.create.mockResolvedValue({ _id: 'log3', actionType: 'Reassigned' });
    Ambulance.findByIdAndUpdate.mockResolvedValue({});
    Incident.findByIdAndUpdate.mockResolvedValue({ _id: 'inc1', trackingCode: 'EMG-1001' });

    const res = await request(app).post('/api/dispatch-logs/reassign').send({
      incident: 'inc1',
      previousAmbulance: 'amb1',
      ambulance: 'amb2',
      dispatcher: 'disp1',
    });

    expect(res.statusCode).toBe(201);
    expect(Ambulance.findByIdAndUpdate).toHaveBeenCalledWith('amb1', {
      status: 'Available',
      isTrafficDelayed: false,
    });
    expect(Ambulance.findByIdAndUpdate).toHaveBeenCalledWith('amb2', {
      status: 'Dispatched',
      isTrafficDelayed: false,
    });
  });

  it('GET /api/dispatch-logs/:id returns 404 when log does not exist', async () => {
    DispatchLog.findById.mockResolvedValue(null);

    const res = await request(app).get('/api/dispatch-logs/nonexistent123');

    expect(res.statusCode).toBe(404);
  });
});