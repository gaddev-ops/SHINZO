const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const file = path.join(__dirname, '../src/audio/taskActionSounds.ts');
const output = ts.transpileModule(fs.readFileSync(file,'utf8'), {
  fileName:file, compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}
}).outputText;
const players = [];
const mockAudio = {createAudioPlayer(source) {
  const p={source,volume:1,plays:0,seeks:0,play(){this.plays++},async seekTo(){this.seeks++}};
  players.push(p); return p;
}};
const m = new Module(file,module);m.filename=file;
m.require = id => {
  if (id==='expo-audio') return mockAudio;
  if (id==='react-native') return {Platform:{OS:'android'}};
  if (id.endsWith('.wav')) return id;
  return require(id);
};
m._compile(output,file);
(async()=>{
  await m.exports.playTaskActionSound('started');
  await m.exports.playTaskActionSound('completed');
  await m.exports.playTaskActionSound('started');
  assert.equal(players.length,2,'One persistent player per action');
  assert.equal(players[0].plays,2);
  assert.equal(players[0].seeks,1);
  assert.equal(players[1].plays,1);
  assert.equal(players[0].volume,.65);
  assert.match(players[0].source,/shinzo_task_begin.wav$/);
  assert.match(players[1].source,/shinzo_task_finish.wav$/);
  const handler = fs.readFileSync(path.join(__dirname,'../src/widget/widgetTaskHandler.tsx'),'utf8');
  assert.match(handler,/await applyWidgetAction\(action, taskId\)/);
  assert.match(handler,/await notifyWidgetAction\(action, title, taskId\)/);
  assert.ok(handler.indexOf('await notifyWidgetAction(')>handler.indexOf('await applyWidgetAction('));
  console.log('OK: distinct UI sounds, player reuse, replay and widget confirmation after committed action');
})().catch(e=>{console.error(e);process.exitCode=1});
