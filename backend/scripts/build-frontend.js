'use strict';
/* Builds public/index.html (the rider app the API serves) from the design file web/app.html
   plus web/server-link.js. The design file is copied byte-for-byte except for the last line of its
   script, `boot();`, which becomes "detect the API, switch on server mode, then boot". */
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'web/app.html'), 'utf8');
const link = fs.readFileSync(path.join(root, 'web/server-link.js'), 'utf8');
const marker = '\nboot();';
const at = html.lastIndexOf(marker);
if (at < 0) throw new Error('web/app.html: could not find the final boot(); call');
const tail = `\n${link}\ndetectServer().then(on => { SRV.on = on; if (on) { wireReviewPanel(); startPolling(); } boot(); });`;
const out = html.slice(0, at) + tail + html.slice(at + marker.length);
fs.mkdirSync(path.join(root, 'public'), { recursive: true });
fs.writeFileSync(path.join(root, 'public/index.html'), out);
console.log(`public/index.html written (${out.length} bytes)`);
