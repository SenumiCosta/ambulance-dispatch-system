const {
  calculateDistanceKm,
  estimateEtaMinutes,
  findNearestAvailableAmbulance,
} = require('../src/modules/dispatchLogs/haversine');

describe('Haversine Distance & Nearest Ambulance Helper', () => {
  const colomboFort = { lat: 6.9344, lng: 79.8428 };
  const borella = { lat: 6.9147, lng: 79.8778 };
  const dehiwala = { lat: 6.8511, lng: 79.8659 };

  it('returns 0 km for identical coordinates', () => {
    expect(calculateDistanceKm(colomboFort, colomboFort)).toBe(0);
  });

  it('calculates realistic distance between Colombo Fort and Borella', () => {
    const km = calculateDistanceKm(colomboFort, borella);
    expect(km).toBeGreaterThan(3.5);
    expect(km).toBeLessThan(5.5);
  });

  it('doubles ETA when traffic delay is active', () => {
    const normalEta = estimateEtaMinutes(10, false);
    const delayedEta = estimateEtaMinutes(10, true);
    expect(delayedEta).toBeGreaterThan(normalEta);
  });

  it('selects the nearest Available ambulance and ignores Dispatched units', () => {
    const ambulances = [
      { _id: '1', vehicleNumber: 'WP-01', status: 'Dispatched', currentLocation: colomboFort },
      { _id: '2', vehicleNumber: 'WP-02', status: 'Available', currentLocation: dehiwala },
      { _id: '3', vehicleNumber: 'WP-03', status: 'Available', currentLocation: borella },
    ];

    const result = findNearestAvailableAmbulance(colomboFort, ambulances);
    expect(result).not.toBeNull();
    expect(result.ambulance._id).toBe('3');
    expect(result.etaMinutes).toBeGreaterThanOrEqual(1);
  });

  it('returns null when no ambulances are available', () => {
    const ambulances = [
      { _id: '1', status: 'Dispatched', currentLocation: borella },
    ];
    expect(findNearestAvailableAmbulance(colomboFort, ambulances)).toBeNull();
  });
});