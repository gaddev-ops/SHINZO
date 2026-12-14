/** Checks the distributed files before installing and building SHINZO. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const pkg = JSON.parse(read('package.json'));
const config = JSON.parse(read('app.json')).expo;
const eas = JSON.parse(read('eas.json'));
const check = (label, fn) => { fn(); process.stdout.write(`OK - ${label}\n`); };
check('Expo / application', () => {
  assert.equal(config.name, 'SHINZO');
  assert.equal(config.slug, 'frontend');
  assert.equal(config.android.package, 'com.shinzo.app');
  assert.equal(config.extra.eas.projectId, 'ffb982af-6c58-4561-a9f2-abb1d144d3ac');
  assert.ok(config.android.versionCode >= 2);
});
check('Profil de compilation APK', () => {
  assert.equal(eas.build.preview.android.buildType, 'apk');
  assert.equal(eas.cli.appVersionSource, 'local');
});
check('Bibliothèque et plugin du widget', () => {
  assert.equal(pkg.main, 'index.ts');
  assert.equal(pkg.dependencies['react-native-android-widget'], '0.26.0');
  assert.ok(config.plugins.some((p) => Array.isArray(p) && p[0] === 'react-native-android-widget' && p[1].widgets.some(w => w.name === 'ShinzoToday')));
  assert.match(read('index.ts'), /registerWidgetTaskHandler\(widgetTaskHandler\)/);
});
check('Ressources du projet', () => {
  for (const image of ['icon.png', 'adaptive-icon.png', 'splash-image.png', 'favicon.png']) {
    assert.ok(fs.statSync(path.join(root, 'assets', 'images', image)).size > 1000, image);
  }
});
check('Actions du widget et enregistrement atomique', () => {
  assert.match(read('src/widget/lifecycle.ts'), /saveTaskWithEvent\(next, event, expected\)/);
  assert.match(read('src/widget/ShinzoTodayWidget.tsx'), /SHINZO_START/);
  assert.match(read('src/widget/ShinzoTodayWidget.tsx'), /SHINZO_FINISH/);
  assert.match(read('src/data/store.tsx'), /Termine d'abord la tâche précédente/);
});
check('Tous les fichiers TS/TSX sont syntaxiquement valides', () => {
  const ts = require('typescript');
  let count = 0;
  function walk(dir) {
    for (const f of fs.readdirSync(dir, { withFileTypes:true })) {
      if (f.name === 'node_modules' || f.name === '.expo') continue;
      const file = path.join(dir, f.name);
      if (f.isDirectory()) walk(file);
      else if (/\.(ts|tsx)$/.test(f.name)) {
        const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, f.name.endsWith('x')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
        assert.deepEqual(source.parseDiagnostics.map(d => d.messageText), [], file);
        count++;
      }
    }
  }
  walk(path.join(root,'app'));
  walk(path.join(root,'src'));
  const entry = ts.createSourceFile('index.ts', read('index.ts'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  assert.equal(entry.parseDiagnostics.length, 0);
  process.stdout.write(`  ${count+1} fichiers TS/TSX analysés\n`);
});
const legacyLock = !read('yarn.lock').includes('react-native-android-widget@');
if (legacyLock) {
  console.log('AVERTISSEMENT: yarn.lock est antérieur au widget. Exécuter yarn install pour le mettre à jour avant compilation.');
  assert.equal(eas.build.preview.env.EAS_NO_FROZEN_LOCKFILE, '1', 'Le profil preview doit permettre la première mise à jour');
}
console.log('Préflight statique OK. Les tests TypeScript complets et la compilation native sont à faire sur le PC.');
