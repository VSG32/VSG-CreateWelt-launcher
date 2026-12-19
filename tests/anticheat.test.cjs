const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const exe = path.join(root, 'build', 'anticheat', 'VSG-Anticheat.exe');
const hasExe = fs.existsSync(exe);

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

test('anticheat: self-test challenge-response', { skip: !hasExe && 'VSG-Anticheat.exe не собран' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vsg-ac-'));
  const log = path.join(dir, 'last_run.log');
  const nonce = 'test-nonce-' + Date.now();
  const hash = sha256(exe);
  const res = spawnSync(exe, ['--selftest', '--nonce', nonce, '--log', log, '--expected-sha256', hash], { encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr);
  const text = fs.readFileSync(log, 'utf8');
  assert.match(text, new RegExp(`OK ${nonce}`));
});

test('anticheat: неверный ожидаемый SHA-256 блокирует self-test', { skip: !hasExe && 'VSG-Anticheat.exe не собран' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vsg-ac-'));
  const log = path.join(dir, 'last_run.log');
  const res = spawnSync(exe, ['--selftest', '--nonce', 'bad', '--log', log, '--expected-sha256', 'deadbeef'], { encoding: 'utf8' });
  assert.equal(res.status, 3);
  assert.match(fs.readFileSync(log, 'utf8'), /FAIL bad/);
});

test('anticheat: читерский файл уходит в карантин по имени', { skip: !hasExe && 'VSG-Anticheat.exe не собран' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vsg-ac-'));
  const mods = path.join(dir, 'mods');
  fs.mkdirSync(mods);
  const sample = fs
    .readdirSync(path.join(root, 'resources', 'modpack', 'mods'))
    .find((f) => /Jade.*\.jar$/i.test(f));
  if (!sample) return;
  fs.copyFileSync(path.join(root, 'resources', 'modpack', 'mods', sample), path.join(mods, 'legit-mod.jar'));
  fs.copyFileSync(path.join(root, 'resources', 'modpack', 'mods', sample), path.join(mods, 'flywheel-legit.jar'));
  fs.copyFileSync(path.join(root, 'resources', 'modpack', 'mods', sample), path.join(mods, 'xray-1.21.1-neoforge.jar'));

  const report = path.join(dir, 'report.json');
  const log = path.join(dir, 'last_run.log');
  const blocklist = path.join(root, 'resources', 'anticheat', 'blocklist.json');
  const res = spawnSync(
    exe,
    [
      '--nonce', 'scan-test',
      '--scan', mods,
      '--report', report,
      '--log', log,
      '--expected-sha256', sha256(exe),
      '--blocklist', blocklist
    ],
    { encoding: 'utf8' }
  );
  assert.equal(res.status, 0, res.stderr);
  const data = JSON.parse(fs.readFileSync(report, 'utf8'));
  assert.equal(data.nonce, 'scan-test');
  assert.equal(data.scanned, 3);
  assert.equal(data.quarantined.length, 1);
  assert.equal(data.quarantined[0].file, 'xray-1.21.1-neoforge.jar');
  assert.equal(fs.existsSync(path.join(mods, 'xray-1.21.1-neoforge.jar')), false);
  assert.equal(fs.existsSync(path.join(mods, 'legit-mod.jar')), true);
  assert.equal(fs.existsSync(path.join(mods, 'flywheel-legit.jar')), true);
  assert.match(fs.readFileSync(log, 'utf8'), /QUARANTINED xray-1.21.1-neoforge.jar/);
});

test('anticheat: severity=critical без SHA-256 не удаляет, а карантинит по имени', { skip: !hasExe && 'VSG-Anticheat.exe не собран' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vsg-ac-'));
  const mods = path.join(dir, 'mods');
  fs.mkdirSync(mods);
  const sample = fs
    .readdirSync(path.join(root, 'resources', 'modpack', 'mods'))
    .find((f) => /Jade.*\.jar$/i.test(f));
  if (!sample) return;
  fs.copyFileSync(path.join(root, 'resources', 'modpack', 'mods', sample), path.join(mods, 'name-only-critical.jar'));
  const blocklist = path.join(dir, 'blocklist.json');
  fs.writeFileSync(blocklist, JSON.stringify({
    version: 1,
    entries: [{ sha256: '', sha1: '', filename: 'name-only-critical.jar', modid: '', category: 'test', reason: 'name only', severity: 'critical' }]
  }));
  const report = path.join(dir, 'report.json');
  const log = path.join(dir, 'last_run.log');
  const res = spawnSync(exe, ['--nonce', 'hash-only', '--scan', mods, '--report', report, '--log', log, '--expected-sha256', sha256(exe), '--blocklist', blocklist], { encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr);
  const data = JSON.parse(fs.readFileSync(report, 'utf8'));
  assert.equal(data.removed.length, 0);
  assert.equal(data.quarantined.length, 1);
  assert.equal(data.quarantined[0].matchType, 'filename');
  assert.equal(fs.existsSync(path.join(mods, 'name-only-critical.jar')), false);
  assert.match(fs.readFileSync(log, 'utf8'), /match=filename/);
});