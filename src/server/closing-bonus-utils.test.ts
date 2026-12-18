import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAllClosingBonusesForAdmin,
  getClosingBonusesForStatus,
  isClosingStatusUnlocked,
} from './closing-bonus-utils';

test('closing bonuses are strictly gated behind AKTIF_LUNAS status', () => {
  assert.equal(isClosingStatusUnlocked('TERKUNCI'), false);
  assert.equal(isClosingStatusUnlocked(''), false);
  assert.equal(isClosingStatusUnlocked(undefined), false);
  assert.equal(isClosingStatusUnlocked('AKTIF_LUNAS'), true);

  assert.deepEqual(getClosingBonusesForStatus('TERKUNCI'), []);
  assert.deepEqual(getClosingBonusesForStatus(null), []);

  const unlocked = getClosingBonusesForStatus('AKTIF_LUNAS');
  assert.equal(unlocked.length, 2);
  assert.equal(
    unlocked[0].url,
    'https://drive.google.com/drive/folders/1NOcl4hoPVUnQ6lwu4sYp5tnOhovY6JD6?usp=sharing'
  );
  assert.equal(
    unlocked[1].url,
    'https://drive.google.com/drive/folders/1XxF-kAjuYoOavKgIYO4zQ8-KmPyS2SLr?usp=sharing'
  );
  assert.equal(getAllClosingBonusesForAdmin().length, 2);
});
