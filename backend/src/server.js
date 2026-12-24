const env = require('./config/env');
const { connectDB } = require('./config/db');
const app = require('./app');
const { startGmailSyncScheduler, startDiscoveryScheduler } = require('./services/schedulerService');

async function start() {
  await connectDB();
  app.listen(env.PORT, () => {
    console.log(`[server] listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });
  startGmailSyncScheduler();
  startDiscoveryScheduler();
}

start().catch((err) => {
  console.error('[server] failed to start', err);
  process.exit(1);
});
