const fs = require('fs');
const os = require('os');
const path = require('path');
const express = require('express');
const request = require('supertest');
const serveFrontend = require('../src/middleware/serveFrontend');
const notFound = require('../src/middleware/notFound');

describe('Serving the built frontend', () => {
  let dist;
  let app;

  beforeAll(() => {
    dist = fs.mkdtempSync(path.join(os.tmpdir(), 'dist-'));
    fs.mkdirSync(path.join(dist, 'assets'));
    fs.writeFileSync(path.join(dist, 'index.html'), '<div id="root"></div>');
    fs.writeFileSync(path.join(dist, 'assets', 'app-abc.js'), 'ok');
    app = express();
    serveFrontend(app, dist);
    app.use(notFound);
  });

  afterAll(() => fs.rmSync(dist, { recursive: true, force: true }));

  it.each(['/', '/jobs/123', '/apiary'])('serves the app for %s', async (url) => {
    const res = await request(app).get(url);
    expect(res.status).toBe(200);
    expect(res.text).toContain('id="root"');
  });

  it('serves hashed assets with long caching', async () => {
    const res = await request(app).get('/assets/app-abc.js');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('immutable');
  });

  it.each(['/api/nope', '/api', '/assets/old.js'])('returns 404 for %s, not the app', async (url) => {
    expect((await request(app).get(url)).status).toBe(404);
  });
});
