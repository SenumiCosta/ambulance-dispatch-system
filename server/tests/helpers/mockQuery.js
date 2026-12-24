// Helpers for mocking Mongoose without a database.

// A chainable, awaitable fake query: Model.find().populate().sort() resolves to `value`.
const mockQuery = (value) => {
  const query = {
    populate: jest.fn(() => query),
    sort: jest.fn(() => query),
    select: jest.fn(() => query),
    then: (resolve, reject) => Promise.resolve(value).then(resolve, reject),
  };
  return query;
};

// A fake Mongoose document with toJSON/toObject that hide the password hash.
const mockDoc = (data) => {
  const plain = () => {
    const copy = { ...data };
    delete copy.passwordHash;
    return copy;
  };
  return { ...data, toJSON: plain, toObject: plain };
};

module.exports = { mockQuery, mockDoc };
