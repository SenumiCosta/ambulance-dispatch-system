const EARTH_RADIUS_KM = 6371;
const DEFAULT_AMBULANCE_SPEED_KMH = 40;

const toRadians = (deg) => (deg * Math.PI) / 180;

/**
 * Calculates great-circle distance (in km) between two GPS points.
 */
const calculateDistanceKm = (pointA, pointB) => {
  const dLat = toRadians(pointB.lat - pointA.lat);
  const dLng = toRadians(pointB.lng - pointA.lng);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(pointA.lat)) *
      Math.cos(toRadians(pointB.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((EARTH_RADIUS_KM * c).toFixed(2));
};

/**
 * Estimates travel time in minutes based on distance and traffic state.
 */
const estimateEtaMinutes = (distanceKm, isTrafficDelayed = false) => {
  const speedKmh = isTrafficDelayed
    ? DEFAULT_AMBULANCE_SPEED_KMH * 0.5
    : DEFAULT_AMBULANCE_SPEED_KMH;
  return Math.max(1, Math.ceil((distanceKm / speedKmh) * 60));
};

/**
 * Finds the closest Available ambulance to an incident location.
 */
const findNearestAvailableAmbulance = (incidentLocation, ambulances = []) => {
  const available = ambulances.filter(
    (amb) => amb.status === 'Available' && amb.currentLocation
  );

  if (available.length === 0) return null;

  let best = null;
  let minDistance = Infinity;

  for (const amb of available) {
    const distanceKm = calculateDistanceKm(incidentLocation, amb.currentLocation);
    if (distanceKm < minDistance) {
      minDistance = distanceKm;
      best = {
        ambulance: amb,
        distanceKm,
        etaMinutes: estimateEtaMinutes(distanceKm, amb.isTrafficDelayed),
      };
    }
  }

  return best;
};

module.exports = {
  calculateDistanceKm,
  estimateEtaMinutes,
  findNearestAvailableAmbulance,
};