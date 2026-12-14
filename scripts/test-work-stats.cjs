/** Run: node scripts/test-work-stats.cjs (requires TypeScript in the project or NODE_PATH). */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const filename = path.resolve(__dirname, '../src/domain/workStats.ts');
const js = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { fileName: filename, compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText;
const context = { exports: {}, Date, Map, Math, Number, String };
vm.runInNewContext(js, context);
const { actualDurationMinutes, startDelayMinutes, workStatsByDay } = context.exports;
const base = { id: 'a', durationMin: 60, status: 'done', scheduledDate: '2026-11-11', preferredTime: '18:00', startedAt: '2026-11-11T18:05:00', completedAt: '2026-11-11T19:20:00' };
let passed = 0;
function check(name, cb) { cb(); passed++; console.log(`OK — ${name}`); }
check('Durée réelle ≠ durée estimée', () => assert.equal(actualDurationMinutes(base), 75));
check('Retard après début prévu', () => assert.equal(startDelayMinutes(base), 5));
check('Début avant heure prévue : retard nul', () => assert.equal(startDelayMinutes({ ...base, startedAt: '2026-11-11T17:55:00' }), 0));
check('Sans horaire planifié : retard inconnu', () => assert.equal(startDelayMinutes({ ...base, preferredTime: null }), null));
check('Ancienne tâche sans startedAt : durée inconnue', () => assert.equal(actualDurationMinutes({ ...base, startedAt: null }), null));
check('Tâche en cours : pas de durée comptée comme terminée', () => assert.equal(actualDurationMinutes({ ...base, status: 'in_progress', completedAt: null }), null));
check('Fin avant début : durée inconnue', () => assert.equal(actualDurationMinutes({ ...base, completedAt: '2026-11-11T17:00:00' }), null));
check('Agrégation réelle et retard par jour', () => {
  const days = workStatsByDay([base, { ...base, id: 'b', startedAt: null }, { ...base, id: 'c', status: 'in_progress', completedAt: null }], ['2026-11-11']);
  assert.equal(days[0].actualMin, 75); assert.equal(days[0].estimatedMin, 60);
  assert.equal(days[0].started, 2); assert.equal(days[0].finishedTracked, 1); assert.equal(days[0].lateStarts, 2);
});
check('Travail traversant minuit attribué au jour de fin', () => {
  const days = workStatsByDay([{ ...base, startedAt: '2026-11-11T23:50:00', completedAt: '2026-11-12T00:10:00', preferredTime: null }], ['2026-11-11', '2026-11-12']);
  assert.equal(days[0].started, 1); assert.equal(days[0].actualMin, 0);
  assert.equal(days[1].started, 0); assert.equal(days[1].actualMin, 20);
});
check('Tâche rouverte : aucune durée ancienne conservée', () => {
  const reopened = { ...base, status: 'pending', startedAt: null, completedAt: null };
  assert.equal(actualDurationMinutes(reopened), null);
  const [day] = workStatsByDay([reopened], ['2026-11-11']);
  assert.equal(day.actualMin, 0);
  assert.equal(day.started, 0);
  assert.equal(day.finishedTracked, 0);
});
check('Tâche re-démarrée : seule la nouvelle période est mesurée', () => {
  const finishedAgain = { ...base, startedAt: '2026-11-11T19:00:00', completedAt: '2026-11-11T19:20:00' };
  assert.equal(actualDurationMinutes(finishedAgain), 20);
});
check('Planification automatique : retard calculé depuis les sessions', () => {
  const automatic = { ...base, preferredTime: null };
  const sessions = [{ id: 'session-1', taskId: 'a', date: '2026-11-11', start: '18:00', end: '19:00' }];
  assert.equal(startDelayMinutes(automatic, sessions), 5);
  const [day] = workStatsByDay([automatic], ['2026-11-11'], sessions);
  assert.equal(day.lateStarts, 1);
  assert.equal(day.totalDelayMin, 5);
});
check('Plusieurs sessions : la première du jour est le début prévu', () => {
  const automatic = { ...base, preferredTime: null };
  const sessions = [
    { id: 's2', taskId: 'a', date: '2026-11-11', start: '19:00' },
    { id: 's1', taskId: 'a', date: '2026-11-11', start: '18:00' },
    { id: 'other', taskId: 'other-task', date: '2026-11-11', start: '17:00' },
  ];
  assert.equal(startDelayMinutes(automatic, sessions), 5);
});
check('Pas de session au bon jour : retard inconnu', () => {
  const automatic = { ...base, preferredTime: null };
  assert.equal(startDelayMinutes(automatic, [{ taskId: 'a', date: '2026-11-12', start: '18:00' }]), null);
});
check('Date et heure incorrectes : pas de retard fictif', () => {
  assert.equal(startDelayMinutes({ ...base, scheduledDate: '2026-02-30' }), null);
  assert.equal(startDelayMinutes({ ...base, preferredTime: '25:00' }), null);
  assert.equal(startDelayMinutes({ ...base, startedAt: 'invalid' }), null);
});
check('Fin corrompue ou absente : temps réel inconnu', () => {
  assert.equal(actualDurationMinutes({ ...base, completedAt: 'invalid' }), null);
  assert.equal(actualDurationMinutes({ ...base, completedAt: null }), null);
});
console.log(`${passed} tests de statistiques réelles réussis.`);
