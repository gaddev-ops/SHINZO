/** SHINZO source syntax + reminder regression smoke tests. Run: node scripts/verify-shinzo.cjs */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
let scanned = 0;
const diagnostics = [];
function scan(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) scan(filename);
    else if (/\.tsx?$/.test(entry.name)) {
      scanned++;
      const result = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
        fileName: filename,
        reportDiagnostics: true,
        compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
      });
      for (const d of result.diagnostics || []) {
        if (d.category === ts.DiagnosticCategory.Error) diagnostics.push(`${path.relative(root, filename)}: ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`);
      }
    }
  }
}
scan(path.join(root, 'src'));
scan(path.join(root, 'app'));
const plannerPath = path.join(root, 'src/notifications/planner.ts');
const compiled = ts.transpileModule(fs.readFileSync(plannerPath, 'utf8'), {
  fileName: plannerPath, compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
}).outputText;
const sandbox = { exports: {}, Date, Set, Map, Number, String, Object, Array, Math };
vm.runInNewContext(compiled, sandbox, { filename: 'planner.js' });
const { planTaskReminders, parseLeads, parseLateInterval } = sandbox.exports;
const planned = new Date(2026, 10, 12, 18, 0);
const now = new Date(2026, 10, 12, 17, 40).getTime();
const task = { id: 'test', title: 'Test', status: 'pending', scheduledDate: '2026-11-12', preferredTime: '18:00' };
function jobs(tasks, lateInterval = 5) {
  return planTaskReminders({ tasks, sessions: [], leads: [7, 5, 2, 1, 0], lateInterval, lateWindow: 15, now });
}
const cases = {
  'Rappels 7/5/2/1/0 et 5/10/15 minutes après': JSON.stringify(jobs([task]).map(x => x.date.getTime() - planned.getTime())) === JSON.stringify([-7,-5,-2,-1,0,5,10,15].map(x => x * 60000)),
  'Aucun rappel pour tâche commencée': jobs([{ ...task, status: 'in_progress' }]).length === 0,
  'Aucun rappel pour tâche terminée': jobs([{ ...task, status: 'done' }]).length === 0,
  'Rappels tardifs désactivables': jobs([task], 0).length === 5,
  'Paramètres malformés normalisés': JSON.stringify(parseLeads('7,5,foo,99')) === '[7,5]' && parseLateInterval('invalid') === 5,
  'Tâche sans heure ignorée': jobs([{ ...task, preferredTime: null }]).length === 0,
  'Chaque rappel possède un horaire distinct': new Set(jobs([task]).slice(0, 5).map(x => x.date.getTime())).size === 5,
  'Les rappels passés ne sont pas reprogrammés': (() => {
    const lateNow = new Date(2026, 10, 12, 17, 56).getTime();
    const result = planTaskReminders({ tasks: [task], sessions: [], leads: [7, 5, 2, 1, 0], lateInterval: 0, lateWindow: 15, now: lateNow });
    return JSON.stringify(result.map(x => x.date.getTime() - planned.getTime())) === JSON.stringify([-2, -1, 0].map(x => x * 60000));
  })(),
  'Une session prioritaire conserve les horaires des rappels': (() => {
    const session = { taskId: 'test', date: '2026-11-12', start: '18:00' };
    const result = planTaskReminders({ tasks: [{ ...task, preferredTime: '19:00' }], sessions: [session], leads: [7, 5, 2, 1, 0], lateInterval: 0, lateWindow: 15, now });
    return result.length === 5 && result[0].date.getTime() === planned.getTime() - 7 * 60000;
  })(),

};
for (const [label, passed] of Object.entries(cases)) console.log(`${passed ? 'OK' : 'FAIL'} — ${label}`);
for (const error of diagnostics) console.error(`ERROR — ${error}`);
console.log(`${scanned} fichiers TS/TSX analysés ; ${diagnostics.length} erreurs de syntaxe ; ${Object.values(cases).filter(Boolean).length}/${Object.keys(cases).length} tests de rappels réussis.`);
console.log('IMPORTANT : ce contrôle ne remplace pas npx tsc --noEmit ni une compilation Android.');
if (diagnostics.length || Object.values(cases).some(value => !value)) process.exitCode = 1;
