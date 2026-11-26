'use strict';
/* Runs every tests/*.test.js with node:test. Lists the files itself so it works the same on Windows,
   where the shell doesn't expand "*" in npm scripts. Extra args go to node (e.g. npm test -- --test-name-pattern=auth). */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const dir = path.join(__dirname, '..', 'tests');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.test.js')).sort().map(f => path.join(dir, f));
const r = spawnSync(process.execPath, ['--test', '--test-concurrency=1', ...process.argv.slice(2), ...files], { stdio: 'inherit' });
process.exit(r.status === null ? 1 : r.status);
