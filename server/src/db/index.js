const env = require('../config/env');

let adapter = null;

function createAdapter(driver = env.dbDriver, target = driver === 'mongodb' ? env.mongodbUri : env.sqlitePath) {
  if (driver === 'mongodb') {
    const MongoAdapter = require('./mongoAdapter');
    return new MongoAdapter(target);
  }
  const SqliteAdapter = require('./sqliteAdapter');
  return new SqliteAdapter(target);
}

async function initDb(customAdapter) {
  adapter = customAdapter || createAdapter();
  await adapter.connect();
  await seedReferenceDepartments();
  return adapter;
}

function getDb() {
  if (!adapter) {
    throw new Error('Database has not been initialized');
  }
  return adapter;
}

async function seedReferenceDepartments() {
  const count = await adapter.countDepartments();
  if (count > 0) return;

  // Default PSG CAS department (additional departments can be added by an admin later)
  const departments = [
    { code: 'BCC', name: 'B.Com Computer Application - B', category: 'Academic' },
  ];

  for (const dept of departments) {
    await adapter.createDepartment(dept);
  }
}

module.exports = {
  initDb,
  getDb,
  createAdapter,
};
