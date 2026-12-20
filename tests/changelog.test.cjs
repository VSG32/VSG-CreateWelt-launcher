const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');

const changelog = require('../changelog.json');
const { DEFAULT_SETTINGS, deepMerge } = require('../src/main/defaults');

const moduleUrl = pathToFileURL(path.join(__dirname, '..', 'src', 'shared', 'changelog.mjs')).href;

async function load() {
  return import(moduleUrl);
}

test('changelog.json содержит все выпущенные версии и поля релизов', async () => {
  const { sortReleases } = await load();
  const sorted = sortReleases(changelog.releases);
  assert.deepEqual(
    sorted.map((r) => r.version),
    ['1.0.0', '1.1.0', '1.1.1', '1.2.0', '1.3.0', '1.3.1', '1.4.0', '1.5.0', '1.5.1', '1.5.2', '1.5.3', '1.5.4', '1.5.5', '1.5.6', '1.5.7']
  );
  for (const release of sorted) {
    assert.match(release.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(release.title);
    assert.ok(release.summary);
    assert.ok(Array.isArray(release.added));
    assert.ok(Array.isArray(release.changed));
    assert.ok(Array.isArray(release.fixed));
    assert.ok(Array.isArray(release.removed));
  }
});

test('sortReleases сортирует от старого к новому независимо от порядка в файле', async () => {
  const { sortReleases } = await load();
  const shuffled = [
    { version: '1.3.1', date: '2026-12-19' },
    { version: '1.0.0', date: '2026-12-17' },
    { version: '1.2.0', date: '2026-12-18' },
    { version: 'v1.4.0', date: '2026-12-19' },
    { version: '1.1.1', date: '2026-12-18' }
  ];
  assert.deepEqual(
    sortReleases(shuffled).map((r) => r.version),
    ['1.0.0', '1.1.1', '1.2.0', '1.3.1', '1.4.0']
  );
});

test('попап «Что нового» показывается при смене версии и скрывается после принятия', async () => {
  const { shouldShowWhatsNew } = await load();
  const releases = changelog.releases;

  const firstRun = shouldShowWhatsNew({ currentVersion: '1.5.4', lastSeenVersion: '', releases });
  assert.equal(firstRun.show, true);
  assert.equal(firstRun.release.version, '1.5.4');

  const afterUpdate = shouldShowWhatsNew({ currentVersion: '1.5.4', lastSeenVersion: '1.5.3', releases });
  assert.equal(afterUpdate.show, true);
  assert.equal(afterUpdate.release.version, '1.5.4');

  const alreadyAccepted = shouldShowWhatsNew({ currentVersion: '1.5.4', lastSeenVersion: '1.5.4', releases });
  assert.equal(alreadyAccepted.show, false);
  assert.equal(alreadyAccepted.release.version, '1.5.4');
});

test('после «Принять» lastSeenVersion сохраняется в настройках', async () => {
  const { markSeenPatch, hasUnreadUpdates } = await load();
  const patch = markSeenPatch('v1.5.7');
  assert.deepEqual(patch, { updates: { lastSeenVersion: '1.5.7' } });

  const saved = deepMerge(DEFAULT_SETTINGS, patch);
  assert.equal(saved.updates.lastSeenVersion, '1.5.7');
  assert.equal(hasUnreadUpdates(changelog.releases, saved.updates.lastSeenVersion), false);
  assert.equal(hasUnreadUpdates(changelog.releases, '1.3.1'), true);
});

test('latestRelease и findRelease работают с версией из app.getVersion', async () => {
  const { latestRelease, findRelease, compareVersions } = await load();
  assert.equal(latestRelease(changelog.releases).version, '1.5.7');
  assert.equal(findRelease(changelog.releases, 'v1.3.1').title.includes('Iris'), true);
  assert.equal(compareVersions('1.5.4', '1.5.3'), 1);
  assert.equal(compareVersions('1.5.4', '1.5.4'), 0);
});
