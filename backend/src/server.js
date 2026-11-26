'use strict';
const http = require('node:http');
const fs = require('node:fs');
const { config, assertProductionSafe } = require('./config');
const { readJson, send } = require('./lib/http');
const { E } = require('./lib/errors');
const mw = require('./middleware');
const router = require('./routes');

function createServer() {
  return http.createServer(async (req, res) => {
    mw.context(req); mw.securityHeaders(req, res);
    res.on('finish', () => mw.accessLog(req, res));
    try {
      const path = req.url.split('?')[0];
      if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
      // The rider app (single HTML file) is served from the same origin as the API.
      if (req.method === 'GET' && (path === '/' || path === '/app' || path.startsWith('/t/'))) {
        if (!fs.existsSync(config.frontendFile)) throw E.notFound('App');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache',
          'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline' https://checkout.razorpay.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https://*.razorpay.com; connect-src 'self' https://*.razorpay.com; frame-src https://api.razorpay.com https://checkout.razorpay.com; frame-ancestors 'none'" });
        return fs.createReadStream(config.frontendFile).pipe(res);
      }
      if (!path.startsWith('/api/')) throw E.notFound('Page');
      const m = router.match(req.method, path);
      if (!m.route) { if (m.pathHit) { const e = E.notFound('Route'); e.status = 405; e.code = 'METHOD_NOT_ALLOWED'; e.message = 'Method not allowed.'; throw e; } throw E.notFound('Route'); }
      req.params = m.params;
      req.body = await readJson(req);
      for (const h of m.route.handlers) { await h(req, res); if (res.writableEnded) break; }
      if (!res.writableEnded) send(res, 204);
    } catch (e) { mw.handleError(req, res, e); }
  });
}

if (require.main === module) {
  assertProductionSafe();
  const { migrate } = require('./db/migrate');
  (async () => {
    if (process.argv.includes('--migrate')) await migrate();
    const server = createServer();
    server.listen(config.port, () => console.log(JSON.stringify({ level: 'info', msg: `Bloop API on :${config.port}`, env: config.env })));
    if (config.jobsEnabled) require('./jobs').start();
    const stop = () => server.close(() => require('./db').closeDb().then(() => process.exit(0)));
    process.on('SIGTERM', stop); process.on('SIGINT', stop);
  })().catch(e => { console.error(e.message); process.exit(1); });
}
module.exports = { createServer };
