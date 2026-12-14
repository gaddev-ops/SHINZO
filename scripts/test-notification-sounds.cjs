/** Validate native notification sound assets and category routing using mock Expo APIs. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const cfg = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
const plugin = cfg.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-notifications')?.[1];
assert.ok(plugin, 'expo-notifications plugin');
assert.equal(plugin.icon, './assets/images/notification-icon.png');
assert.equal(plugin.sounds.length, 7);
const soundNames=['shinzo_before.wav','shinzo_start.wav','shinzo_late.wav','shinzo_deadline.wav','shinzo_review.wav','shinzo_task_begin.wav','shinzo_task_finish.wav'];
for (const sound of soundNames) {
  assert.ok(plugin.sounds.includes('./assets/sounds/' + sound), 'Declared sound ' + sound);
  const buf = fs.readFileSync(path.join(root, 'assets/sounds', sound));
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF', 'WAV header');
  assert.equal(buf.toString('ascii', 8, 12), 'WAVE', 'WAV format');
  assert.ok(buf.length > 10000, 'Non-empty sound');
}
const calls = {channels: [], scheduled: [], cancelled: []};
const pending = new Map();
const fake = {
  AndroidImportance: { HIGH: 4 },
  SchedulableTriggerInputTypes: { DATE: 'date', DAILY: 'daily' },
  setNotificationHandler: () => {},
  getPermissionsAsync: async () => ({granted: true,canAskAgain: true,status:'granted'}),
  requestPermissionsAsync: async () => ({granted: true,canAskAgain: true,status:'granted'}),
  setNotificationChannelAsync: async (id, config) => {calls.channels.push({id,...config});return config;},
  getAllScheduledNotificationsAsync: async () => Array.from(pending.values()),
  cancelScheduledNotificationAsync: async (id) => {calls.cancelled.push(id);pending.delete(id)},
  scheduleNotificationAsync: async (request) => {calls.scheduled.push(request);const identifier=request.identifier || String(calls.scheduled.length);pending.set(identifier,{...request,identifier});return identifier},
  addNotificationResponseReceivedListener: () => ({remove:()=>{}}),
};
const compiled = ts.transpileModule(fs.readFileSync(path.join(root, 'src/notifications/index.ts'), 'utf8'), {
  fileName:'index.ts', compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}
}).outputText;
const now=Date.now();
const d=new Date();const today=[d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
const dayAfterTomorrow=new Date(d.getFullYear(),d.getMonth(),d.getDate()+2);
const ahead=[dayAfterTomorrow.getFullYear(),String(dayAfterTomorrow.getMonth()+1).padStart(2,'0'),String(dayAfterTomorrow.getDate()).padStart(2,'0')].join('-');
const tsRequire = (name) => {
  if (name === 'expo-notifications') return fake;
  if (name === 'react-native') return {Platform: {OS:'android'}};
  if (name === '@/src/domain/dates') return {
    todayKey: () => today,
    addDays: (day,delta)=>{const [y,m,dd]=day.split('-').map(Number);const date=new Date(y,m-1,dd+delta);return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')},
    fromKey: (day) => {const [y,m,dd]=day.split('-').map(Number);return new Date(y,m-1,dd)},
    minutesOf:()=>21*60,
    formatShort:(key)=>key,
  };
  if (name === './planner') return {
    parseLeads:()=>[7,5,2,1,0],parseLateInterval:()=>5,parseLateWindow:()=>60,
    planTaskReminders:()=>['before','start','late'].map((kind,i)=>({date:new Date(now+(i+1)*60000),kind,title:kind,body:kind,route:'/task/demo'}))
  };
  if (name === './syncQueue') return {createLatestOnlyQueue: (fn) => (input) => fn(input, () => false)};
  throw new Error('Unexpected require '+name);
};
const sandbox={__DEV__:false,exports:{},module:{exports:{}},require:tsRequire,console,Date,Object,Promise,Number,Math};
vm.runInNewContext(compiled,sandbox,{filename:'notifications.js'});
const app=sandbox.exports;
(async () => {
  assert.equal((await app.requestPermission()).granted,true);
  assert.equal(calls.channels.length,7,'seven channels registered');
  assert.equal(new Set(calls.channels.map(c=>c.id)).size,7);
  assert.deepEqual(calls.channels.map(c=>c.sound),soundNames);
  calls.channels.length = 0;
  const task={id:'demo',title:'Demo',status:'pending',importance:'high',deadline:ahead};
  const result=await app.syncNotifications({tasks:[task],sessions:[],setting:(k)=>({notif_sessions:'1',notif_deadlines:'1',notif_review:'1'}[k]??'1')});
  assert.equal(result,6);
  assert.equal(calls.cancelled.length,0);
  assert.equal(calls.scheduled.length,6);
  await app.syncNotifications({tasks:[task],sessions:[],setting:(k)=>({notif_sessions:'1',notif_deadlines:'1',notif_review:'1'}[k]??'1')});
  assert.equal(calls.scheduled.length,6,'Unchanged reminders must not be rescheduled');
  const scheduledSounds=calls.scheduled.map(x=>x.content.sound);
  for(const name of soundNames.slice(0,5))assert.ok(scheduledSounds.includes(name),'scheduled '+name);
  for(const request of calls.scheduled){
    const channel=calls.channels.find(c=>c.id===request.trigger.channelId);
    assert.ok(channel,'known channel');assert.equal(channel.sound,request.content.sound,'content and channel sound match');
  }
  const beforeActions = calls.scheduled.length;
  await app.notifyWidgetAction('SHINZO_START','Révision','abc');
  await app.notifyWidgetAction('SHINZO_FINISH','Révision','abc');
  assert.equal(calls.scheduled.length,beforeActions+2,'Two widget action notifications');
  const actions = calls.scheduled.slice(-2);
  assert.deepEqual(actions.map(x=>x.content.sound),['shinzo_task_begin.wav','shinzo_task_finish.wav']);
  assert.ok(actions.every(x=>x.trigger.channelId && !x.trigger.type),'Immediate channel-aware triggers');
  assert.equal(actions[0].content.data.route,'/task/abc');
  console.log('OK: seven WAV resources, seven Android channels, 5 scheduled categories + widget start/finish sounds');
})().catch(e=>{console.error(e);process.exitCode=1});
