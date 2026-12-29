const path = require('path');
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const morgan = require('morgan');
const env = require('./config/env');
const routes = require('./routes');
const errorHandler = require('./middleware/errorHandler');
const notFound = require('./middleware/notFound');
const serveFrontend = require('./middleware/serveFrontend');

const app = express();

// Behind a host's reverse proxy, the client IP (used by the rate limiters) comes
// from X-Forwarded-For. Trust only the known number of proxies: trusting all of
// them would let a client spoof its IP and dodge the login limiter.
app.set('trust proxy', env.TRUST_PROXY_HOPS);

app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

if (env.NODE_ENV !== 'test') {
  app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));
}

app.use('/api', routes);

if (env.NODE_ENV === 'production') {
  serveFrontend(app, path.resolve(__dirname, '../../frontend/dist'));
}

app.use(notFound);
app.use(errorHandler);

module.exports = app;
