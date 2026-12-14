/* Run: node scripts/test-android-widget.cjs — no native SDK required. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
function compileRelative(file, mocks) {
  const absolute = path.join(root, file);
  const source = fs.readFileSync(absolute, 'utf8');
  const output = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true }, fileName: absolute });
  const m = new Module(absolute, module);
  m.filename = absolute;
  m.paths = Module._nodeModulePaths(path.dirname(absolute));
  m.require = function (key) {
    if (Object.prototype.hasOwnProperty.call(mocks, key)) return mocks[key];
    return module.require(key);
  };
  m._compile(output.outputText, absolute);
  return m.exports;
}

const { buildWidgetModel, localDateKey } = compileRelative('src/widget/model.ts', {});
const date = new Date(2026, 10, 12, 18, 0); // local 12 Nov
function task(id, status, dateKey='2026-11-12', time='18:00', dependsOn=null) {
  return { id, title:id, status, scheduledDate:dateKey, preferredTime:time, dependsOn };
}
const tasks=[task('terminée','done'),task('attente','pending','2026-11-12','10:00'),task('active','in_progress','2026-11-11'),task('bloquée','pending','2026-11-12','11:00','inconnue'), task('plus-tard','pending','2026-11-12','12:00')];
const m=buildWidgetModel(tasks,date);
assert.equal(localDateKey(date), '2026-11-12');
assert.equal(m.total,5);
assert.equal(m.done,1);
assert.equal(m.inProgress,1);
assert.equal(m.tasks.length,3);
assert.equal(m.tasks[0].id,'active');
assert.equal(m.tasks[2].blocked,true);
console.log('OK widget selection, local day, completed count, active priority and dependencies');

const db=new Map([["a",task('a','pending')],["b",{...task('b','in_progress'),startedAt:'2026-11-12T12:00:00.000Z'}],["c",task('c','pending','2026-11-12','10:00','a')],["d",{...task('d','in_progress'),startedAt:null}]]);
const events=[];
const driver={async loadAll(){return { tasks:[...db.values()],sessions:[],settings:{} };}, async saveTaskWithEvent(next,event,expected){
  assert.equal(db.get(next.id)?.status,expected,'optimistic state check');
  assert.equal(event.taskId,next.id,'event/task identity');
  db.set(next.id,next); events.push(event);
}};
const { applyWidgetAction } = compileRelative('src/widget/lifecycle.ts',{
  '@/src/data/driver': {driver},
  '@/src/data/types': { nowIso:()=>new Date().toISOString(),newId:()=>`e-${events.length}` },
});
(async()=>{
 await applyWidgetAction('SHINZO_START','a');
 assert.equal(db.get('a').status,'in_progress');
 assert.ok(db.get('a').startedAt);
 assert.equal(events.at(-1).type,'started');
 await applyWidgetAction('SHINZO_FINISH','a');
 assert.equal(db.get('a').status,'done');
 assert.ok(db.get('a').completedAt);
 assert.equal(events.at(-1).type,'completed');
 await assert.rejects(applyWidgetAction('SHINZO_START','a'));
 await assert.rejects(applyWidgetAction('SHINZO_FINISH','d'));
 await applyWidgetAction('SHINZO_START','c');
 assert.equal(db.get('c').status,'in_progress');
 await assert.rejects(applyWidgetAction('SHINZO_START','missing'),/introuvable/);
 console.log('OK widget persisted start/finish, duplicate guard, missing timestamp, dependency and events');
})().catch(err=>{console.error(err);process.exitCode=1});
