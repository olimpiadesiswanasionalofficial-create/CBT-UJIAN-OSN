import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { USER_GUIDE_META, USER_GUIDE_SECTIONS } from './user-guide-data.ts';

test('User Guide contains all 9 detailed chapters in sequential order', () => {
  assert.equal(USER_GUIDE_SECTIONS.length, 9);
  USER_GUIDE_SECTIONS.forEach((sec, index) => {
    assert.equal(sec.chapterNumber, index + 1);
    assert.ok(sec.id.length > 3);
    assert.ok(sec.title.length > 10);
    assert.ok(sec.subtitle.length > 15);
    assert.ok(sec.summary.length > 40);
    assert.ok(sec.steps.length >= 3, `Chapter ${sec.chapterNumber} must have at least 3 detailed steps`);
    assert.ok(sec.uiHighlights.length >= 3, `Chapter ${sec.chapterNumber} must explain at least 3 UI elements`);
    assert.ok(sec.callouts.length >= 1, `Chapter ${sec.chapterNumber} must have at least 1 tip/warning/info callout`);

    sec.steps.forEach((st, stIdx) => {
      assert.equal(st.stepNumber, stIdx + 1);
      assert.ok(st.title.length > 5);
      assert.ok(st.description.length > 25);
    });
  });
});

test('Every User Guide screenshot file exists in public/assets/guide and is non-empty PNG', () => {
  const guideDir = path.join(process.cwd(), 'public', 'assets', 'guide');
  for (const sec of USER_GUIDE_SECTIONS) {
    assert.equal(sec.screenshotPath, `/assets/guide/${sec.screenshotFile}`);
    const fullPath = path.join(guideDir, sec.screenshotFile);
    assert.ok(fs.existsSync(fullPath), `Missing screenshot asset: ${fullPath}`);
    const stat = fs.statSync(fullPath);
    assert.ok(stat.size > 10_000, `Screenshot too small / corrupt: ${fullPath}`);
  }
});

test('User Guide metadata matches official OSN/ATMA routes and leaks no admin secrets', () => {
  assert.equal(USER_GUIDE_META.pdfDownloadUrl, '/api/user-guide.pdf');
  assert.ok(USER_GUIDE_META.legalLine2.includes('NPSN: K9997632'));
  const serialized = JSON.stringify({ USER_GUIDE_META, USER_GUIDE_SECTIONS });
  assert.ok(!serialized.includes('Nauracantik'), 'Must never expose admin password in user guide');
  assert.ok(serialized.includes('555-512-4926'), 'Must document official BCA payment account');
  assert.ok(serialized.includes('IDR 99.000'), 'Must document official Final ticket fee');
  assert.ok(serialized.includes('https://silabus-omega.vercel.app/'), 'Must document official syllabus link');
  assert.ok(serialized.includes('https://juknis-chi.vercel.app/'), 'Must document official juknis link');
});
