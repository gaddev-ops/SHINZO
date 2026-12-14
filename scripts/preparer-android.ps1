# SHINZO — vérification puis compilation cloud EAS (aucune compilation Gradle locale).
# Depuis frontend : .\scripts\preparer-android.ps1 -Build
param([switch]$Build)
$ErrorActionPreference = 'Stop'
Set-Location (Resolve-Path (Join-Path $PSScriptRoot '..'))
Write-Host "SHINZO : $(Get-Location)"
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js doit être installé (version 22.13+ ou 24).' }
if (-not (Get-Command yarn -ErrorAction SilentlyContinue)) { throw 'Installe Yarn 1.22.x ou active Corepack.' }
$expo = (Get-Content -Raw .\app.json | ConvertFrom-Json).expo
if ($expo.slug -ne 'frontend' -or $expo.owner -ne 'gad_dev' -or
    $expo.extra.eas.projectId -ne 'ffb982af-6c58-4561-a9f2-abb1d144d3ac' -or
    $expo.android.package -ne 'com.shinzo.app') {
  throw 'Configuration Expo/EAS non conforme. Vérifie app.json avant de lancer un build.'
}
Write-Host 'Installation / mise à jour des dépendances (widget Android inclus)...'
yarn install
if ($LASTEXITCODE -ne 0) { throw 'Échec de yarn install.' }
Write-Host 'Vérification du lockfile mis à jour...'
yarn install --frozen-lockfile
if ($LASTEXITCODE -ne 0) { throw 'Échec de yarn install.' }
Write-Host 'Validation TypeScript...'
& .\node_modules\.bin\tsc.cmd --noEmit
if ($LASTEXITCODE -ne 0) { throw 'Erreurs TypeScript : ne compile pas avant correction.' }
Write-Host 'Tests consolidés APK2 + notifications + widget...'
node .\scripts\test-merged.cjs
if ($LASTEXITCODE -ne 0) { throw 'Les tests de régression ont échoué.' }
Write-Host 'Vérification Expo Doctor...'
& .\node_modules\.bin\expo-doctor.cmd
if ($LASTEXITCODE -ne 0) { throw 'Expo Doctor signale une incompatibilité : vérifie avant le build.' }
Write-Host 'Contrôles locaux terminés.'
if ($Build) {
  Write-Host 'Démarrage du build EAS preview (APK Android)...'
  npx eas-cli build --platform android --profile preview
  if ($LASTEXITCODE -ne 0) { throw 'La compilation EAS a échoué ou a été interrompue.' }
} else {
  Write-Host 'Pour lancer le build cloud : .\scripts\preparer-android.ps1 -Build'
}
