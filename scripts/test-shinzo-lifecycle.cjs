/**
 * SHINZO smoke tests for task lifecycle and web persistence.
 * Run after installing project dependencies: node scripts/test-shinzo-lifecycle.cjs
 * Uses Node's assert + the project's TypeScript compiler; no emulator required.
 * These are mocked tests, not an Android SQLite/React integration test.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log('✓', name); };
function compile(rel) {
  const filename = path.join(root, rel);
  const result = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    fileName: filename,
    reportDiagnostics: true,
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
  });
  if (result.diagnostics.length) {
    throw new Error(result.diagnostics.map(d => ts.flattenDiagnosticMessageText(d.messageText, '\n')).join('\n'));
  }
  return { filename, code: result.outputText };
}
function loadCompiled(rel, mock) {
  const { filename, code } = compile(rel);
  const m = new Module(filename, module);
  m.filename = filename;
  m.paths = Module._nodeModulePaths(path.dirname(filename));
  const original = Module._load;
  Module._load = function (request, parent, isMain) {
    if (Object.hasOwn(mock, request)) return mock[request];
    return original.apply(this, arguments);
  };
  try { m._compile(code, filename); } finally { Module._load = original; }
  return m.exports;
}
function fakeTask(id='task-1') {
  return { id, title:'Réviser', description:null, importance:'medium', durationMin:30,
    deadline:null, projectId:null, dependsOn:null, scheduledDate:'2026-11-12',
    preferredTime:'10:00', status:'pending', postponeCount:0, lastPostponeReason:null,
    createdAt:'2026-11-12T08:00:00.000Z', updatedAt:'2026-11-12T08:00:00.000Z',
    startedAt:null, completedAt:null };
}
const clone = (v) => structuredClone(v);
const blank = () => ({ tasks:[], projects:[], events:[], settings:{}, blocks:[], sessions:[] });
async function run() {
  const expo = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
  check('EAS project ID, slug, account and Android package', () => {
    assert.equal(expo.slug, 'frontend');
    assert.equal(expo.owner, 'gad_dev');
    assert.equal(expo.extra.eas.projectId, 'ffb982af-6c58-4561-a9f2-abb1d144d3ac');
    assert.equal(expo.android.package, 'com.shinzo.app');
    assert.equal(expo.android.versionCode, 2);
  });

  let database = blank();
  const webStorage = new Map();
  globalThis.localStorage = {
    getItem: (k) => webStorage.get(k) ?? null,
    setItem: (k, v) => { webStorage.set(k, v); },
  };
  const web = loadCompiled('src/data/driver.web.ts', {});
  const a = fakeTask();
  const event = (type, id='e-'+type) => ({ id, taskId:a.id, type, createdAt:'2026-11-12T10:00:00.000Z',
    reason:null,note:null,fromDate:null,toDate:null });
  await web.driver.saveTaskWithEvent(a, event('created'));
  database = await web.driver.loadAll();
  check('Web: task and event persisted together', () => {
    assert.equal(database.tasks.length, 1);
    assert.equal(database.events.length, 1);
  });
  const started = { ...a, status:'in_progress', startedAt:'2026-11-12T10:00:00.000Z' };
  await web.driver.saveTaskWithEvent(started, event('started'), 'pending');
  check('Web: status checked before commit', () => assert.equal((webStorage.get('shinzo_db_v1') || '').includes('in_progress'), true));
  const beforeConflict = webStorage.get('shinzo_db_v1');
  await assert.rejects(web.driver.saveTaskWithEvent({ ...started, status:'done' }, event('completed'), 'pending'));
  check('Web: conflict makes no change', () => assert.equal(webStorage.get('shinzo_db_v1'), beforeConflict));
  await assert.rejects(web.driver.saveTaskWithEvent(started, event('started'), 'in_progress'));
  check('Web: duplicate event ID makes no change', () => assert.equal(webStorage.get('shinzo_db_v1'), beforeConflict));
  const originalSet = globalThis.localStorage.setItem;
  globalThis.localStorage.setItem = () => { throw Error('write failed'); };
  await assert.rejects(web.driver.saveTaskWithEvent({ ...started, status:'done' }, event('completed'), 'in_progress'));
  globalThis.localStorage.setItem = originalSet;
  check('Web: write error preserves old snapshot', () => assert.equal(webStorage.get('shinzo_db_v1'), beforeConflict));
  delete globalThis.localStorage;
  await assert.rejects(web.driver.saveTask(fakeTask('missing-storage')), /indisponible/);
  check('Web: no silent success without localStorage', () => assert.ok(true));
  globalThis.localStorage = { getItem: k => webStorage.get(k) ?? null, setItem: (k,v) => webStorage.set(k,v) };

  const selectors = loadCompiled('src/domain/selectors.ts', {
    './dates': { localDay: iso => iso.slice(0, 10) },
    './types': { IMPORTANCE_WEIGHT: { low:1, medium:2, high:3, critical:4 } },
  });
  check('Stats: actual elapsed time between Start and Finish', () => {
    assert.equal(selectors.elapsedTaskMinutes({startedAt:'2026-11-12T09:00:00Z',completedAt:'2026-11-12T10:20:00Z'}),80);
  });
  check('Stats: legacy completed tasks have no invented duration', () => {
    assert.equal(selectors.elapsedTaskMinutes({startedAt:null,completedAt:'2026-11-12T10:20:00Z'}),null);
  });
  check('Stats: legacy estimated chart remains separate from real measured work', () => {
    const completed = {...fakeTask('measured'),status:'done',startedAt:'2026-11-12T09:00:00Z',completedAt:'2026-11-12T10:20:00Z'};
    const old = {...fakeTask('legacy'),status:'done',startedAt:null,completedAt:'2026-11-12T10:00:00Z'};
    const [stats] = selectors.dailyStats([completed,old],[],['2026-11-12']);
    assert.equal(stats.done,2);assert.equal(stats.doneMin,60);
  });

  let persisted = blank(), renderUpdates = 0, rejectWrites = false;
  const playedSounds = [];
  const fakeDriver = {
    loadAll: async () => clone(persisted),
    saveTaskWithEvent: async (task, evt, expected) => {
      if (rejectWrites) throw Error('forced write failure');
      if (evt.taskId !== task.id) throw Error('bad event task');
      const idx = persisted.tasks.findIndex(t => t.id === task.id);
      if (expected !== undefined && (idx < 0 || persisted.tasks[idx].status !== expected)) throw Error('stale state');
      const copy = clone(persisted);
      if (idx < 0) copy.tasks.unshift(clone(task)); else copy.tasks[idx] = clone(task);
      copy.events.unshift(clone(evt));
      persisted = copy;
    },
  };
  let store;
  const React = {
    createContext: () => ({}), useCallback: fn => fn, useContext: () => store,
    useEffect: () => {}, useMemo: fn => fn(), useRef: value => ({ current:value }),
    useState: initial => [initial, setter => { renderUpdates++; if (typeof setter === 'function') setter(persisted); }],
    createElement: (_component, props) => { if (props?.value) store = props.value; return {}; },
  };
  const mock = {
    react: { __esModule:true, default:React, ...React },
    'react-native': { AppState: { addEventListener: () => ({ remove() {} }) }, Platform: { OS: 'web' } },
    '@/src/theme': { setThemePreference: () => {} },
    '@/src/domain/types': { DEFAULT_SETTINGS:{} },
    '@/src/audio/taskActionSounds': { playTaskActionSound: (kind) => { playedSounds.push(kind); return Promise.resolve(); } },
    './driver': { driver:fakeDriver },
    './types': { newId: (()=>{let i=0;return ()=>`test-id-${++i}`})(), nowIso:()=>'2026-11-12T10:00:00.000Z' },
  };
  loadCompiled('src/data/store.tsx', mock).DataProvider({children:null});
  const task = await store.createTask({ title:'Test', description:null, importance:'high',durationMin:60,
    deadline:null, projectId:null, dependsOn:null,scheduledDate:'2026-11-12',preferredTime:'10:00' });
  check('Store: new task and created event', () => {
    assert.equal(persisted.tasks[0].id,task.id); assert.equal(persisted.events[0].type,'created');
  });
  const live = await store.startTask(task.id);
  check('Store: pending → in_progress with timestamp', () => {
    assert.equal(live.status,'in_progress'); assert.ok(live.startedAt); assert.equal(persisted.events[0].type,'started'); assert.deepEqual(playedSounds,['started']);
  });
  await assert.rejects(store.postponeTask(task.id, {toDate:'2026-11-15',reason:'Test',note:null}), /planifiée/);
  check('Store: in-progress task cannot be postponed', () => assert.equal(persisted.tasks[0].scheduledDate,'2026-11-12'));
  await assert.rejects(store.recordMissed(task.id,'Test',null),/commencée/);
  check('Store: in-progress task cannot be marked missed', () => assert.equal(persisted.tasks[0].status,'in_progress'));
  const done = await store.finishTask(task.id);
  check('Store: in_progress → done preserves startedAt', () => {
    assert.equal(done.status,'done');assert.equal(done.startedAt,live.startedAt);assert.ok(done.completedAt); assert.deepEqual(playedSounds,['started','completed']);
  });
  await assert.rejects(store.startTask(task.id), /planifiée/);
  check('Store: done task cannot be started directly', () => assert.equal(persisted.tasks[0].status,'done'));
  const reopened = await store.toggleComplete(task.id);
  check('Store: reopen clears timestamps',()=>{
    assert.equal(reopened.status,'pending');assert.equal(reopened.startedAt,null);assert.equal(reopened.completedAt,null);
  });
  const countBefore = renderUpdates;
  const beforeError = clone(persisted);
  rejectWrites = true;
  await assert.rejects(store.startTask(task.id), /forced write failure/);
  check('Store: failure does not update state or persistence',()=>{
    assert.equal(renderUpdates,countBefore); assert.deepEqual(persisted,beforeError); assert.deepEqual(playedSounds,['started','completed']);
  });
  rejectWrites = false;
  await store.postponeTask(task.id,{toDate:'2026-11-14',reason:'Imprévu',note:'Report'});
  check('Store: postponement persisted with event',()=>{
    assert.equal(persisted.tasks[0].scheduledDate,'2026-11-14');
    assert.equal(persisted.events[0].type,'postponed');
  });
  await store.recordMissed(task.id,'Imprévu',null);
  check('Store: missed task unplanned with event',()=>{
    assert.equal(persisted.tasks[0].scheduledDate,null);
    assert.equal(persisted.events[0].type,'missed');
  });
  console.log(`\n${passed} tests terminés (avec stockage web réel et React/SQLite simulés).`);
}
run().catch((err) => { console.error(err); process.exitCode = 1; });
