// Integration tests: HTTP request -> Express routes -> real JWT/RBAC middleware -> controller.
// Only the Mongoose model is mocked, so no database is needed.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret';

jest.mock('../src/modules/crew/crew.model', () => {
  const actual = jest.requireActual('../src/modules/crew/crew.model');
  return {
    findById: jest.fn(),
    findOne: jest.fn(),
    find: jest.fn(),
    create: jest.fn(),
    findByIdAndUpdate: jest.fn(),
    findByIdAndDelete: jest.fn(),
    ROLES: actual.ROLES,
    STAFF_ROLES: actual.STAFF_ROLES,
    SHIFT_STATUSES: actual.SHIFT_STATUSES,
    STAFF_ROLES_BY_ROLE: actual.STAFF_ROLES_BY_ROLE,
    DEFAULT_STAFF_ROLE: actual.DEFAULT_STAFF_ROLE,
  };
});

const request = require('supertest');
const bcrypt = require('bcryptjs');
const CrewMember = require('../src/modules/crew/crew.model');
const app = require('../src/app');
const { signToken } = require('../src/middleware/auth');
const { resetLoginAttempts, MAX_FAILED_ATTEMPTS } = require('../src/middleware/loginRateLimit');
const { mockQuery, mockDoc } = require('./helpers/mockQuery');

const ADMIN = { _id: '65f0000000000000000000a1', fullName: 'Admin', email: 'admin@test.lk', role: 'admin', staffRole: 'Admin' };
const DISPATCHER = { _id: '65f0000000000000000000a2', fullName: 'Disp', email: 'disp@test.lk', role: 'dispatcher', staffRole: 'Dispatcher' };
const CREW = { _id: '65f0000000000000000000a3', fullName: 'Kamal', email: 'kamal@test.lk', role: 'crew', staffRole: 'Paramedic', shiftStatus: 'Off Duty' };
const HOSPITAL = { _id: '65f0000000000000000000a4', fullName: 'Nurse', email: 'nurse@test.lk', role: 'hospital', staffRole: 'HospitalStaff' };
const USERS = [ADMIN, DISPATCHER, CREW, HOSPITAL];

const bearer = (user) => ({ Authorization: `Bearer ${signToken(user)}` });

describe('Crew / Auth API', () => {
  let passwordHash;

  beforeAll(async () => {
    passwordHash = await bcrypt.hash('correct-password', 10);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    resetLoginAttempts();
    // protect() and the controller both look users up by id
    CrewMember.findById.mockImplementation((id) => {
      const user = USERS.find((u) => u._id === String(id));
      return mockQuery(user ? mockDoc(user) : null);
    });
  });

  describe('POST /api/crew/login', () => {
    it('returns a JWT and the user (without password hash) for valid credentials', async () => {
      CrewMember.findOne.mockReturnValue(mockQuery(mockDoc({ ...CREW, passwordHash })));

      const res = await request(app)
        .post('/api/crew/login')
        .send({ email: 'KAMAL@test.lk ', password: 'correct-password' });

      expect(res.statusCode).toBe(200);
      expect(res.body.token).toEqual(expect.any(String));
      expect(res.body.user.role).toBe('crew');
      expect(res.body.user.passwordHash).toBeUndefined();
      // email is normalised before lookup
      expect(CrewMember.findOne).toHaveBeenCalledWith({ email: 'kamal@test.lk' });
    });

    it('returns the same 401 message for a wrong password and an unknown email', async () => {
      CrewMember.findOne.mockReturnValueOnce(mockQuery(mockDoc({ ...CREW, passwordHash })));
      const wrongPassword = await request(app)
        .post('/api/crew/login')
        .send({ email: CREW.email, password: 'wrong-password' });

      CrewMember.findOne.mockReturnValueOnce(mockQuery(null));
      const unknownEmail = await request(app)
        .post('/api/crew/login')
        .send({ email: 'nobody@test.lk', password: 'whatever1' });

      expect(wrongPassword.statusCode).toBe(401);
      expect(unknownEmail.statusCode).toBe(401);
      expect(wrongPassword.body.message).toBe(unknownEmail.body.message);
    });

    it('returns 400 when email or password is missing', async () => {
      const res = await request(app).post('/api/crew/login').send({ email: CREW.email });
      expect(res.statusCode).toBe(400);
    });

    it(`blocks with 429 after ${MAX_FAILED_ATTEMPTS} failed attempts (brute-force protection)`, async () => {
      CrewMember.findOne.mockReturnValue(mockQuery(mockDoc({ ...CREW, passwordHash })));
      const attempt = () =>
        request(app).post('/api/crew/login').send({ email: CREW.email, password: 'wrong-password' });

      for (let i = 0; i < MAX_FAILED_ATTEMPTS; i += 1) {
        expect((await attempt()).statusCode).toBe(401);
      }
      expect((await attempt()).statusCode).toBe(429);
    });
  });

  describe('GET /api/crew/me', () => {
    it('returns the logged-in staff member', async () => {
      const res = await request(app).get('/api/crew/me').set(bearer(HOSPITAL));
      expect(res.statusCode).toBe(200);
      expect(res.body.email).toBe(HOSPITAL.email);
    });

    it('returns 401 without a token', async () => {
      const res = await request(app).get('/api/crew/me');
      expect(res.statusCode).toBe(401);
    });
  });

  describe('POST /api/crew/register (admin only)', () => {
    const newStaff = {
      fullName: 'Nimal Silva',
      email: 'nimal@test.lk',
      password: 'strongpass1',
      role: 'crew',
      staffRole: 'Driver',
    };

    it.each([
      ['no token', null, 401],
      ['dispatcher', DISPATCHER, 403],
      ['crew', CREW, 403],
      ['hospital', HOSPITAL, 403],
    ])('rejects %s', async (_label, user, status) => {
      const req = request(app).post('/api/crew/register');
      if (user) req.set(bearer(user));
      const res = await req.send(newStaff);
      expect(res.statusCode).toBe(status);
      expect(CrewMember.create).not.toHaveBeenCalled();
    });

    it('lets an admin create staff and stores only a bcrypt hash', async () => {
      CrewMember.create.mockImplementation(async (data) => mockDoc({ _id: 'new-id', ...data }));

      const res = await request(app).post('/api/crew/register').set(bearer(ADMIN)).send(newStaff);

      expect(res.statusCode).toBe(201);
      expect(res.body.passwordHash).toBeUndefined();
      const saved = CrewMember.create.mock.calls[0][0];
      expect(saved.password).toBeUndefined();
      expect(await bcrypt.compare('strongpass1', saved.passwordHash)).toBe(true);
    });

    it('returns 400 for a weak password and 409 for a duplicate email', async () => {
      const weak = await request(app)
        .post('/api/crew/register')
        .set(bearer(ADMIN))
        .send({ ...newStaff, password: 'short' });
      expect(weak.statusCode).toBe(400);

      CrewMember.create.mockRejectedValue({ code: 11000 });
      const dup = await request(app).post('/api/crew/register').set(bearer(ADMIN)).send(newStaff);
      expect(dup.statusCode).toBe(409);
    });

    it('ignores fields that are not allowed (e.g. a client-supplied passwordHash)', async () => {
      CrewMember.create.mockImplementation(async (data) => mockDoc({ _id: 'new-id', ...data }));
      await request(app)
        .post('/api/crew/register')
        .set(bearer(ADMIN))
        .send({ ...newStaff, passwordHash: 'injected', _id: 'evil' });
      const saved = CrewMember.create.mock.calls[0][0];
      expect(saved.passwordHash).not.toBe('injected');
      expect(saved._id).toBeUndefined();
    });
  });

  describe('GET /api/crew', () => {
    it('returns staff for a dispatcher, filtered by role and shift', async () => {
      CrewMember.find.mockReturnValue(mockQuery([mockDoc(CREW)]));
      const res = await request(app)
        .get('/api/crew?role=crew&shiftStatus=On Duty')
        .set(bearer(DISPATCHER));
      expect(res.statusCode).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(CrewMember.find).toHaveBeenCalledWith({ role: 'crew', shiftStatus: 'On Duty' });
    });

    it('returns 403 for crew and hospital users', async () => {
      for (const user of [CREW, HOSPITAL]) {
        const res = await request(app).get('/api/crew').set(bearer(user));
        expect(res.statusCode).toBe(403);
      }
    });

    it('returns 400 for an invalid id and 404 for a missing one', async () => {
      const bad = await request(app).get('/api/crew/not-an-id').set(bearer(ADMIN));
      expect(bad.statusCode).toBe(400);
      const missing = await request(app)
        .get('/api/crew/65f0000000000000000000ff')
        .set(bearer(ADMIN));
      expect(missing.statusCode).toBe(404);
    });
  });

  describe('PUT /api/crew/:id', () => {
    beforeEach(() => {
      CrewMember.findByIdAndUpdate.mockImplementation((_id, fields) =>
        mockQuery(mockDoc({ ...CREW, ...fields }))
      );
    });

    it('lets a dispatcher toggle a crew shift but ignores a role change', async () => {
      const res = await request(app)
        .put(`/api/crew/${CREW._id}`)
        .set(bearer(DISPATCHER))
        .send({ shiftStatus: 'On Duty', role: 'admin' });

      expect(res.statusCode).toBe(200);
      expect(res.body.shiftStatus).toBe('On Duty');
      const fields = CrewMember.findByIdAndUpdate.mock.calls[0][1];
      expect(fields.role).toBeUndefined();
    });

    it('stops a dispatcher from editing a non-crew account', async () => {
      const res = await request(app)
        .put(`/api/crew/${ADMIN._id}`)
        .set(bearer(DISPATCHER))
        .send({ shiftStatus: 'Off Duty' });
      expect(res.statusCode).toBe(403);
    });

    it('re-hashes the password when an admin resets it', async () => {
      await request(app)
        .put(`/api/crew/${CREW._id}`)
        .set(bearer(ADMIN))
        .send({ password: 'brand-new-pass' });
      const fields = CrewMember.findByIdAndUpdate.mock.calls[0][1];
      expect(fields.password).toBeUndefined();
      expect(await bcrypt.compare('brand-new-pass', fields.passwordHash)).toBe(true);
    });

    it('gives the default job title and clears the ambulance when the role changes', async () => {
      await request(app)
        .put(`/api/crew/${CREW._id}`)
        .set(bearer(ADMIN))
        .send({ role: 'hospital' });
      const fields = CrewMember.findByIdAndUpdate.mock.calls[0][1];
      expect(fields.role).toBe('hospital');
      expect(fields.staffRole).toBe('HospitalStaff');
      expect(fields.assignedAmbulance).toBeNull();
    });

    it('stops an admin from changing their own role (lock-out protection)', async () => {
      const res = await request(app)
        .put(`/api/crew/${ADMIN._id}`)
        .set(bearer(ADMIN))
        .send({ role: 'crew' });
      expect(res.statusCode).toBe(400);
      expect(CrewMember.findByIdAndUpdate).not.toHaveBeenCalled();
    });
  });

  describe('DELETE /api/crew/:id', () => {
    it('lets an admin delete a staff member', async () => {
      CrewMember.findByIdAndDelete.mockResolvedValue(mockDoc(CREW));
      const res = await request(app).delete(`/api/crew/${CREW._id}`).set(bearer(ADMIN));
      expect(res.statusCode).toBe(200);
      expect(CrewMember.findByIdAndDelete).toHaveBeenCalledWith(CREW._id);
    });

    it('stops users deleting their own account', async () => {
      const res = await request(app).delete(`/api/crew/${ADMIN._id}`).set(bearer(ADMIN));
      expect(res.statusCode).toBe(400);
    });

    it('stops a dispatcher deleting an admin', async () => {
      const res = await request(app).delete(`/api/crew/${ADMIN._id}`).set(bearer(DISPATCHER));
      expect(res.statusCode).toBe(403);
      expect(CrewMember.findByIdAndDelete).not.toHaveBeenCalled();
    });

    it('rejects a deleted user whose token is still valid', async () => {
      const ghost = { _id: '65f0000000000000000000ee', role: 'admin' };
      const res = await request(app).delete(`/api/crew/${CREW._id}`).set(bearer(ghost));
      expect(res.statusCode).toBe(401);
    });
  });
});
