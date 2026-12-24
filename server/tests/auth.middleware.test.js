// Unit tests for the JWT authentication + RBAC middleware (no HTTP server, no database)
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret';

jest.mock('../src/modules/crew/crew.model', () => ({ findById: jest.fn() }));

const jwt = require('jsonwebtoken');
const CrewMember = require('../src/modules/crew/crew.model');
const { protect, authorize, requireRole, signToken } = require('../src/middleware/auth');

const USER = { _id: '65f0000000000000000000a1', role: 'dispatcher', fullName: 'Disp One' };

// Minimal Express req/res/next test doubles
const mockRes = () => {
  const res = {};
  res.status = jest.fn(() => res);
  res.json = jest.fn(() => res);
  return res;
};
const reqWithToken = (token) => ({ headers: { authorization: `Bearer ${token}` } });

describe('auth middleware', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('signToken', () => {
    it('puts the user id and role in the token payload', () => {
      const payload = jwt.verify(signToken(USER), process.env.JWT_SECRET);
      expect(payload.sub).toBe(USER._id);
      expect(payload.role).toBe('dispatcher');
      expect(payload.exp).toBeGreaterThan(payload.iat);
    });
  });

  describe('protect', () => {
    it('returns 401 when the Authorization header is missing', async () => {
      const res = mockRes();
      const next = jest.fn();
      await protect({ headers: {} }, res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(next).not.toHaveBeenCalled();
    });

    it('returns 401 for a token signed with a different secret (tampered)', async () => {
      const forged = jwt.sign({ sub: USER._id, role: 'admin' }, 'attacker_secret');
      const res = mockRes();
      const next = jest.fn();
      await protect(reqWithToken(forged), res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(CrewMember.findById).not.toHaveBeenCalled();
    });

    it('returns 401 for an expired token', async () => {
      const expired = jwt.sign({ sub: USER._id, role: 'dispatcher' }, process.env.JWT_SECRET, {
        expiresIn: -10,
      });
      const res = mockRes();
      await protect(reqWithToken(expired), res, jest.fn());
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ message: 'Invalid or expired token' });
    });

    it('returns 401 when the account was deleted after the token was issued', async () => {
      CrewMember.findById.mockResolvedValue(null);
      const res = mockRes();
      await protect(reqWithToken(signToken(USER)), res, jest.fn());
      expect(res.status).toHaveBeenCalledWith(401);
    });

    it('attaches the user to req and calls next for a valid token', async () => {
      CrewMember.findById.mockResolvedValue(USER);
      const req = reqWithToken(signToken(USER));
      const next = jest.fn();
      await protect(req, mockRes(), next);
      expect(CrewMember.findById).toHaveBeenCalledWith(USER._id);
      expect(req.user).toBe(USER);
      expect(next).toHaveBeenCalledWith();
    });
  });

  describe('authorize', () => {
    it.each([
      ['admin', ['admin'], true],
      ['dispatcher', ['admin'], false],
      ['crew', ['crew', 'dispatcher'], true],
      ['hospital', ['crew', 'dispatcher'], false],
      ['hospital', [], true], // no roles listed = any logged-in staff
    ])('role %s with allowed %j -> allowed: %s', (role, allowed, expected) => {
      const res = mockRes();
      const next = jest.fn();
      authorize(...allowed)({ user: { role } }, res, next);
      if (expected) {
        expect(next).toHaveBeenCalled();
      } else {
        expect(res.status).toHaveBeenCalledWith(403);
        expect(next).not.toHaveBeenCalled();
      }
    });
  });

  describe('requireRole', () => {
    it('chains protect then authorize, matching the old mockAuth signature', () => {
      const chain = requireRole('admin');
      expect(chain).toHaveLength(2);
      expect(chain[0]).toBe(protect);
    });
  });
});
