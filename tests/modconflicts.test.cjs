const test = require('node:test');
const assert = require('node:assert/strict');
const { detectConflicts } = require('../src/main/modconflicts');

test('modconflicts: Sodium/Embeddium конфликтует с Sable/Veil', () => {
  const conflicts = detectConflicts(
    { title: 'Sodium', slug: 'sodium', filename: 'sodium-neoforge-0.8.15.jar' },
    [{ filename: 'sable-neoforge-1.21.1-2.0.6.jar', title: 'Sable' }]
  );
  assert.equal(conflicts.length, 1);
  assert.match(conflicts[0].reason, /Sable/i);
});

test('modconflicts: OptiFine конфликтует с Sodium', () => {
  const conflicts = detectConflicts(
    { title: 'OptiFine', filename: 'OptiFine_1.21.1.jar' },
    [{ filename: 'embeddium-1.0.0.jar', title: 'Embeddium' }]
  );
  assert.equal(conflicts.length, 1);
  assert.match(conflicts[0].reason, /OptiFine/i);
});

test('modconflicts: обычный мод не конфликтует', () => {
  const conflicts = detectConflicts(
    { title: 'JEI', filename: 'jei-1.21.1.jar' },
    [{ filename: 'create-1.21.1.jar', title: 'Create' }]
  );
  assert.deepEqual(conflicts, []);
});

test('modconflicts: обновление того же проекта не считается конфликтом', () => {
  const conflicts = detectConflicts(
    { title: 'Sable', projectId: '123', filename: 'sable-neoforge-1.21.1-2.0.7.jar' },
    [{ filename: 'sable-neoforge-1.21.1-2.0.6.jar', title: 'Sable', projectId: '123' }]
  );
  assert.deepEqual(conflicts, []);
});
