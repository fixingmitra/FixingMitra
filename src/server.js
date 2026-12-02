const env = require('./config/env');
const connectDatabase = require('./config/database');
const app = require('./app');

let server;

async function start() {
  await connectDatabase();
  server = app.listen(env.PORT, () => console.log(`FixingMitra API listening on port ${env.PORT}`));
}

async function shutdown(signal) {
  console.log(`${signal} received. Shutting down gracefully.`);
  if (server) server.close(() => process.exit(0));
  else process.exit(0);
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
start().catch((error) => {
  console.error('Could not start API:', error.message);
  process.exit(1);
});
