const dns = require('node:dns');
const mongoose = require('mongoose');
const env = require('./env');

// Atlas connection strings (mongodb+srv://) need a DNS SRV lookup. On some
// Windows machines, Node's own resolver fails that lookup (ECONNREFUSED)
// even though the OS resolver succeeds - typically because the configured
// DNS server is IPv6/link-local and Node's c-ares resolver can't use it for
// SRV queries. Pointing Node at public DNS servers fixes it without touching
// the machine's system-wide network settings.
if (env.MONGODB_URI?.startsWith('mongodb+srv://')) {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
}

let connected = false;

async function connectDB(uri = env.MONGODB_URI) {
  if (connected) return mongoose.connection;
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  connected = true;
  console.log(`[db] connected -> ${mongoose.connection.name}`);
  return mongoose.connection;
}

async function disconnectDB() {
  if (!connected) return;
  await mongoose.disconnect();
  connected = false;
}

module.exports = { connectDB, disconnectDB };
