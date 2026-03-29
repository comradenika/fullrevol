/**
 * build-pack.js — упаковщик без electron-builder
 * Копирует Electron runtime + файлы игры → release-pkg/
 * При повторном запуске обновляет только файлы игры (runtime не трогает).
 * Запуск: npm run pack
 */
const fs   = require('fs');
const path = require('path');

const APP_NAME = 'Революция — Валдория в огне';
const OUT_DIR  = path.join(__dirname, 'release-pkg', `${APP_NAME}-win32-x64`);
const E_DIST   = path.join(__dirname, 'node_modules', 'electron', 'dist');
const GAME_FILES = ['index.html', 'main.js'];
const GAME_DIRS  = ['css', 'js', 'fonts', 'images'];

function cpSync(src, dest) {
  if (!fs.existsSync(src)) return;
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    fs.readdirSync(src).forEach(f => cpSync(path.join(src, f), path.join(dest, f)));
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

function rmSyncSafe(p) {
  try { fs.rmSync(p, { recursive: true, force: true }); } catch (_) {}
}

const exeExists = fs.existsSync(path.join(OUT_DIR, `${APP_NAME}.exe`));

if (exeExists) {
  // ── Fast update: only resync game files ──────────────────────────────
  console.log(`\n=== Updating game files in existing build ===\n`);
  const appRes = path.join(OUT_DIR, 'resources', 'app');
  GAME_FILES.forEach(f => {
    rmSyncSafe(path.join(appRes, f));
    cpSync(path.join(__dirname, f), path.join(appRes, f));
  });
  GAME_DIRS.forEach(d => {
    rmSyncSafe(path.join(appRes, d));
    cpSync(path.join(__dirname, d), path.join(appRes, d));
  });
  console.log('Game files updated.');

} else {
  // ── First build: copy full Electron runtime + game files ──────────────
  console.log(`\n=== First-time build: ${APP_NAME} ===\n`);
  fs.mkdirSync(OUT_DIR, { recursive: true });

  console.log('Copying Electron runtime (~170 MB)...');
  cpSync(E_DIST, OUT_DIR);

  const exeSrc  = path.join(OUT_DIR, 'electron.exe');
  const exeDest = path.join(OUT_DIR, `${APP_NAME}.exe`);
  if (fs.existsSync(exeSrc)) fs.renameSync(exeSrc, exeDest);

  const appRes = path.join(OUT_DIR, 'resources', 'app');
  fs.mkdirSync(appRes, { recursive: true });
  GAME_FILES.forEach(f => cpSync(path.join(__dirname, f), path.join(appRes, f)));
  GAME_DIRS.forEach(d  => cpSync(path.join(__dirname, d), path.join(appRes, d)));

  fs.writeFileSync(
    path.join(appRes, 'package.json'),
    JSON.stringify({ name: 'revolution-valdoria', version: '0.0.7', main: 'main.js' }),
    'utf8'
  );

  const sizeMB = (fs.statSync(exeDest).size / 1024 / 1024).toFixed(1);
  console.log(`\nEXE (${sizeMB} MB): ${exeDest}`);
}

console.log(`\nFolder: ${OUT_DIR}\n`);
