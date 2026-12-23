jest.mock('../src/modules/ambulances/ambulance.model', () => ({
  findByIdAndUpdate: jest.fn().mockResolvedValue({}),
  AMBULANCE_STATUSES: ['Available', 'Dispatched', 'On Scene', 'Transporting', 'Maintenance'],
}));

const Ambulance = require('../src/modules/ambulances/ambulance.model');
const { registerAmbulanceSocket } = require('../src/modules/ambulances/ambulance.socket');

// Build a fake io + socket so no real network is needed
const setup = () => {
  const handlers = {};
  const emit = jest.fn();
  const io = { to: jest.fn(() => ({ emit })) };
  const socket = { on: (event, fn) => { handlers[event] = fn; } };
  registerAmbulanceSocket(io, socket);
  return { handlers, io, emit };
};

describe('Ambulance socket events', () => {
  beforeEach(() => jest.clearAllMocks());

  it('saves location and broadcasts to dispatcher and incident rooms', async () => {
    const { handlers, io, emit } = setup();
    await handlers['ambulance:location']({
      ambulanceId: 'a1', trackingCode: 'EMG-1', lat: 6.9, lng: 79.8, etaMinutes: 5,
    });
    expect(Ambulance.findByIdAndUpdate).toHaveBeenCalledWith('a1', {
      currentLocation: { lat: 6.9, lng: 79.8 },
    });
    expect(io.to).toHaveBeenCalledWith('dispatcher');
    expect(io.to).toHaveBeenCalledWith('incident:EMG-1');
    expect(emit).toHaveBeenCalledWith('ambulance:location', expect.objectContaining({ etaMinutes: 5 }));
  });

  it('ignores a location event with invalid coordinates', async () => {
    const { handlers, io } = setup();
    await handlers['ambulance:location']({ ambulanceId: 'a1', lat: 'x', lng: 1 });
    expect(Ambulance.findByIdAndUpdate).not.toHaveBeenCalled();
    expect(io.to).not.toHaveBeenCalled();
  });

  it('ignores an invalid status', async () => {
    const { handlers, io } = setup();
    await handlers['ambulance:statusUpdated']({ ambulanceId: 'a1', status: 'Flying' });
    expect(io.to).not.toHaveBeenCalled();
  });

  it('broadcasts a traffic delay', async () => {
    const { handlers, emit } = setup();
    await handlers['ambulance:trafficDelay']({
      ambulanceId: 'a1', isDelayed: true, updatedEtaMinutes: 12, trackingCode: 'EMG-1',
    });
    expect(Ambulance.findByIdAndUpdate).toHaveBeenCalledWith('a1', { isTrafficDelayed: true });
    expect(emit).toHaveBeenCalledWith('ambulance:trafficDelay', expect.objectContaining({ isDelayed: true }));
  });
});