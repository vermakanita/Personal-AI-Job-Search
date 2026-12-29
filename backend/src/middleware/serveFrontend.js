const path = require('path');
const fs = require('fs');
const express = require('express');

/**
 * Serves the built React app from the same origin as the API, which the
 * sameSite=lax login cookie needs. Unknown page URLs get index.html so
 * React Router can handle them; API routes and missing assets still 404.
 */
function serveFrontend(app, distDir) {
  const indexFile = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexFile)) {
    console.warn(`[server] no frontend build at ${distDir} - serving the API only`);
    return;
  }

  // Vite puts a content hash in asset filenames, so they can be cached forever.
  app.use('/assets', express.static(path.join(distDir, 'assets'), { immutable: true, maxAge: '1y' }));
  app.use(express.static(distDir));
  app.get(/^\/(?!api(?:\/|$)|assets(?:\/|$))/, (req, res) => res.sendFile(indexFile));
}

module.exports = serveFrontend;
