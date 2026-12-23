const { canTransition } = require('../src/modules/incidents/incident.status');
const Incident = require('../src/modules/incidents/incident.model');

describe('canTransition (unit)', () => {
  it.each([
    ['Pending', 'Assigned'],
    ['Assigned', 'En Route'],
    ['En Route', 'On Scene'],
    ['On Scene', 'Transporting'],
    ['Transporting', 'At Hospital'],
    ['At Hospital', 'Completed'],
    ['En Route', 'Assigned'], // reassigned to another ambulance
    ['On Scene', 'Cancelled'], // last step where cancelling is allowed
  ])('allows %s -> %s', (from, to) => {
    expect(canTransition(from, to)).toBe(true);
  });

  it.each([
    ['On Scene', 'Pending'],
    ['On Scene', 'Assigned'],
    ['Transporting', 'Cancelled'], // patient is already on board
    ['Completed', 'En Route'],
    ['Completed', 'Cancelled'],
    ['Cancelled', 'Completed'],
    ['Pending', 'Flying'],
  ])('rejects %s -> %s', (from, to) => {
    expect(canTransition(from, to)).toBe(false);
  });
});

describe('tracking code (unit)', () => {
  it('uses the EMG- prefix and avoids characters that look alike', () => {
    for (let i = 0; i < 500; i += 1) {
      // A new incident gets its code from the schema default, without the database
      expect(new Incident().trackingCode).toMatch(/^EMG-[2-9A-HJKMNP-Z]{6}$/);
    }
  });
});
