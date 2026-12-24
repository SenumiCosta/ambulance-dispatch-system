// Unit tests for the staff business rules (pure functions, no database)
const { pick, normalise, validateStaff, UPDATABLE_FIELDS } = require('../src/modules/crew/crew.validation');
const { hashPassword, verifyPassword } = require('../src/modules/crew/password');

const VALID = {
  fullName: 'Kamal Perera',
  email: 'kamal@ambulance.lk',
  password: 'secret123',
  role: 'crew',
  staffRole: 'Paramedic',
};

describe('crew validation', () => {
  describe('validateStaff', () => {
    it('accepts a valid crew member', () => {
      expect(validateStaff(VALID, { requirePassword: true })).toBeNull();
    });

    it('rejects an unknown role', () => {
      expect(validateStaff({ ...VALID, role: 'superuser' })).toMatch(/Role must be one of/);
    });

    it('rejects a job title that does not match the role', () => {
      // A hospital user cannot be a Paramedic
      expect(validateStaff({ ...VALID, role: 'hospital', staffRole: 'Paramedic' })).toMatch(
        /Staff role for 'hospital'/
      );
    });

    it('rejects a short password (boundary: 7 vs 8 characters)', () => {
      expect(validateStaff({ ...VALID, password: '1234567' })).toMatch(/at least 8/);
      expect(validateStaff({ ...VALID, password: '12345678' })).toBeNull();
    });

    it('requires a password on registration', () => {
      const noPassword = { ...VALID };
      delete noPassword.password;
      expect(validateStaff(noPassword, { requirePassword: true })).toMatch(/Password/);
      expect(validateStaff(noPassword)).toBeNull(); // updates may leave the password unchanged
    });

    it('rejects an invalid shift status and invalid ids', () => {
      expect(validateStaff({ ...VALID, shiftStatus: 'Sleeping' })).toMatch(/Shift status/);
      expect(validateStaff({ ...VALID, assignedAmbulance: 'abc' })).toMatch(/assignedAmbulance/);
    });
  });

  describe('normalise', () => {
    it('fills in the default job title for a role', () => {
      expect(normalise({ role: 'dispatcher' }).staffRole).toBe('Dispatcher');
      expect(normalise({ role: 'hospital' }).staffRole).toBe('HospitalStaff');
    });

    it('clears assignments that do not apply to the role', () => {
      const out = normalise({
        role: 'hospital',
        assignedAmbulance: '65f000000000000000000001',
        assignedHospital: '65f000000000000000000010',
      });
      expect(out.assignedAmbulance).toBeNull();
      expect(out.assignedHospital).toBe('65f000000000000000000010');
    });
  });

  describe('pick (mass-assignment protection)', () => {
    it('only keeps the fields a dispatcher may change', () => {
      const body = { shiftStatus: 'On Duty', role: 'admin', passwordHash: 'x' };
      expect(pick(body, UPDATABLE_FIELDS.dispatcher)).toEqual({ shiftStatus: 'On Duty' });
    });
  });

  describe('password hashing', () => {
    it('stores a bcrypt hash, never the plain password, and verifies it', async () => {
      const hash = await hashPassword('secret123');
      expect(hash).not.toBe('secret123');
      expect(hash).toMatch(/^\$2[aby]\$10\$/);
      await expect(verifyPassword('secret123', hash)).resolves.toBe(true);
      await expect(verifyPassword('wrong-pass', hash)).resolves.toBe(false);
    });
  });
});
