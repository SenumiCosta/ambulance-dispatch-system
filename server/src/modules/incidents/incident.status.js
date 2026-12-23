const INCIDENT_STATUSES = [
  'Pending',
  'Assigned',
  'En Route',
  'On Scene',
  'Transporting',
  'At Hospital',
  'Completed',
  'Cancelled',
];

const CLOSED_STATUSES = ['Completed', 'Cancelled'];

// Ambulance status (Member 2) -> incident status.
// 'Available' and 'Maintenance' are left out on purpose: an incident is closed
// by the hospital handover, not by the ambulance becoming free.
const FROM_AMBULANCE_STATUS = {
  Dispatched: 'En Route',
  'On Scene': 'On Scene',
  Transporting: 'Transporting',
};

/**
 * Decides whether an incident may move from one status to another.
 * Steps only go forward, with two exceptions: a reassignment sends
 * 'En Route' back to 'Assigned', and an incident can be cancelled
 * until the patient is on board.
 */
const canTransition = (from, to) => {
  if (from === to) return true;
  if (CLOSED_STATUSES.includes(from)) return false;

  const fromStep = INCIDENT_STATUSES.indexOf(from);
  const toStep = INCIDENT_STATUSES.indexOf(to);
  if (fromStep === -1 || toStep === -1) return false;

  if (to === 'Cancelled') return fromStep < INCIDENT_STATUSES.indexOf('Transporting');
  if (from === 'En Route' && to === 'Assigned') return true;
  return toStep > fromStep;
};

module.exports = { INCIDENT_STATUSES, FROM_AMBULANCE_STATUS, canTransition };
