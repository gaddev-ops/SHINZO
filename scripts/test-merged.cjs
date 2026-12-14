/** Focused regression suites for the APK2 + widget + reminders merged branch. */
const { spawnSync } = require('node:child_process');
const { join } = require('node:path');
const tests = [
  'test-shinzo-lifecycle.cjs',    // 20 functional mocked-store/web tests
  'verify-shinzo.cjs',           // reminder planning & syntax
  'test-notification-queue.cjs', // coalescing and error recovery
  'test-work-stats.cjs',         // actual duration and lateness
  'test-android-widget.cjs',    // widget model and persisted actions
  'test-merge-guards.cjs',
  'test-notification-sounds.cjs',       // 5 scheduled categories + widget confirmation sounds
  'test-task-action-sounds.cjs',        // in-app playback and widget feedback hooks
  'verify-phase3.cjs',          // native plugin and asset preflight
];
let failure = 0;
for (const name of tests) {
  console.log('\n=== ' + name + ' ===');
  const run = spawnSync(process.execPath,[join(__dirname,name)],{stdio:'inherit', env:process.env});
  if (run.status !== 0) { failure++; console.error('ECHEC : ' + name + ' (' + run.status + ')'); }
}
console.log('\n' + (tests.length - failure) + '/' + tests.length + ' suites réussies');
process.exitCode = failure ? 1 : 0;
