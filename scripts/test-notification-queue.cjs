const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const ts = require('typescript');

const src = fs.readFileSync(path.join(__dirname, '../src/notifications/syncQueue.ts'), 'utf8');
const compiled = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const moduleCtx = { exports: {} };
vm.runInNewContext(`(function(exports){${compiled}\n})(exports);`, moduleCtx);
const { createLatestOnlyQueue } = moduleCtx.exports;
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const applied = [];
  let release;
  const queue = createLatestOnlyQueue(async (value, outdated) => {
    applied.push(value);
    if (value === 'old') await new Promise((resolve) => { release = resolve; });
    if (outdated()) return -1;
    return value.length;
  });
  const a = queue('old');
  await delay(0);
  const b = queue('middle');
  const c = queue('latest');
  release();
  assert.deepEqual(await Promise.all([a,b,c]), [6,6,6]);
  assert.deepEqual(applied, ['old', 'latest']);

  let attempts = 0;
  const retry = createLatestOnlyQueue(async (value) => { attempts++; if (value === 'bad') throw Error('expected'); return 42; });
  await assert.rejects(retry('bad'), /expected/);
  assert.equal(await retry('good'), 42);
  assert.equal(attempts, 2);
  console.log('OK: 4 tests de synchronisation (coalescence, dernier état, erreurs et récupération)');
})().catch((err) => { console.error(err); process.exitCode = 1; });
