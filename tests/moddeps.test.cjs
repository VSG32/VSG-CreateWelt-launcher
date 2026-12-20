const test = require('node:test');
const assert = require('node:assert/strict');
const {
  resolveDependencyTree,
  detectKnownConflicts,
  satisfiesVersion
} = require('../src/main/moddeps');

function adapterFor(map) {
  return {
    getProject: async (projectId, versionId) => {
      const entry = map[projectId];
      if (!entry) throw new Error(`HTTP 404 — ${projectId}`);
      if (entry.versions && versionId) {
        const pinned = entry.versions.find((v) => v.id === versionId);
        if (!pinned) return { project: entry.project, version: null };
        return { project: entry.project, version: pinned };
      }
      return { project: entry.project, version: entry.versions ? entry.versions[0] : entry.version };
    }
  };
}

const iris = {
  project: { id: 'iris', title: 'Iris Shaders', slug: 'iris' },
  version: {
    id: 'iris-v1',
    name: 'Iris 1.7.0',
    fileName: 'iris-neoforge-1.21.1-1.7.0.jar',
    dependencies: [{ projectId: 'sodium', type: 'required' }]
  }
};

const sodium = {
  project: { id: 'sodium', title: 'Sodium', slug: 'sodium' },
  version: {
    id: 'sodium-v1',
    name: 'Sodium 0.6.5',
    fileName: 'sodium-neoforge-1.21.1-0.6.5.jar',
    dependencies: []
  }
};

test('moddeps: Iris → Sodium конфликтует с Veil 4.3.2 из Sable 2.0.6', async () => {
  const result = await resolveDependencyTree(
    { projectId: 'iris' },
    {
      adapter: adapterFor({ iris, sodium }),
      installed: [{ filename: 'sable-neoforge-1.21.1-2.0.6.jar', title: 'Sable' }]
    }
  );
  const conflict = result.issues.find((i) => i.code === 'DEPENDENCY_CONFLICT');
  assert.ok(conflict, 'ожидался конфликт зависимости');
  assert.match(conflict.reason, /Sodium требует Veil 4\.5\.3\+/);
  assert.match(conflict.reason, /4\.3\.2/);
  assert.match(conflict.reason, /Sable 2\.0\.6/);
  assert.ok(result.visited.some((v) => v.projectId === 'sodium'));
});

test('moddeps: отсутствующая зависимость не ставится молча', async () => {
  const result = await resolveDependencyTree(
    { projectId: 'iris' },
    { adapter: adapterFor({ iris }), installed: [] }
  );
  const missing = result.issues.find((i) => i.code === 'DEPENDENCY_NOT_FOUND');
  assert.ok(missing);
  assert.match(missing.reason, /не найдена для 1\.21\.1 NeoForge/);
});

test('moddeps: версия Veil 4.5.3+ не конфликтует', () => {
  const conflicts = detectKnownConflicts(
    { title: 'Sodium', filename: 'sodium-neoforge-1.21.1-0.6.5.jar' },
    [{ filename: 'veil-4.5.3.jar', title: 'Veil' }]
  );
  assert.deepEqual(conflicts, []);
});

test('moddeps: диапазоны версий из Modrinth dependency', () => {
  assert.equal(satisfiesVersion('4.5.3', '>=4.5.3'), true);
  assert.equal(satisfiesVersion('4.3.2', '>=4.5.3'), false);
  assert.equal(satisfiesVersion('4.3.2', '4.3.2'), true);
  assert.equal(satisfiesVersion('2.1.0', '^2.0.0'), true);
});

test('исправленный Sable из pack-v1.1.5 содержит совместимый Veil', () => {
  const installed = require('../resources/modpack/modlist.json').mods;
  const sodium = installed.find(m => m.filename.startsWith('sodium-neoforge'));
  assert.ok(sodium);
  assert.equal(require('../src/main/moddeps').veilState(installed).version, '4.6.0');
  assert.deepEqual(detectKnownConflicts(sodium, installed), []);
});
