const env = require('./config/env');
const { initDb } = require('./db');
const { createApp } = require('./app');

async function start() {
  await initDb();
  const app = createApp();
  app.listen(env.port, () => {
    console.log(`[Voice of Campus] Server listening on http://localhost:${env.port} (db: ${env.dbDriver})`);
  });
}

start().catch((err) => {
  console.error('[Voice of Campus] Fatal startup error:', err);
  process.exit(1);
});
