import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPuspresnasPreviewCacheKey,
  clampPreviewPageIndex,
  getPreviewImageClass,
  getPreviewPageWrapperClass,
  isScreenshotShortcutEvent,
  normalizeAndValidateNisn,
  stepPreviewPageIndex,
} from './puspresnas-preview';

test('buildPuspresnasPreviewCacheKey differentiates docType, identity, and NISN', () => {
  assert.equal(
    buildPuspresnasPreviewCacheKey({
      docType: 'surat_keterangan',
      tokenAkses: 'osn-123',
      nisn: '009988',
    }),
    'surat_keterangan|OSN-123|009988'
  );
  assert.notEqual(
    buildPuspresnasPreviewCacheKey({
      docType: 'surat_keterangan',
      tokenAkses: 'osn-123',
      nisn: '',
    }),
    buildPuspresnasPreviewCacheKey({
      docType: 'surat_keterangan',
      tokenAkses: 'osn-123',
      nisn: '009988',
    })
  );
});

test('clampPreviewPageIndex & stepPreviewPageIndex bound page indices safely', () => {
  assert.equal(clampPreviewPageIndex(-3, 5), 0);
  assert.equal(clampPreviewPageIndex(9, 5), 4);
  assert.equal(clampPreviewPageIndex(2, 5), 2);
  assert.equal(clampPreviewPageIndex(2, 0), 0);

  assert.equal(stepPreviewPageIndex(0, -1, 5), 0);
  assert.equal(stepPreviewPageIndex(0, 1, 5), 1);
  assert.equal(stepPreviewPageIndex(4, 1, 5), 4);
  assert.equal(stepPreviewPageIndex(3, -2, 5), 1);
});

test('getPreviewPageWrapperClass & getPreviewImageClass respond cleanly to zoom and viewMode', () => {
  assert.match(getPreviewImageClass('fit', 'single'), /max-h-\[calc\(92vh-185px\)\]/);
  assert.match(getPreviewImageClass('fit', 'all'), /w-full/);
  assert.match(getPreviewPageWrapperClass('comfortable', 'single'), /max-w-\[700px\]/);
  assert.match(getPreviewPageWrapperClass('large', 'single'), /max-w-\[920px\]/);
});

test('normalizeAndValidateNisn rejects empty/invalid values and normalizes valid NISN/NIS', () => {
  assert.equal(normalizeAndValidateNisn('').valid, false);
  assert.equal(normalizeAndValidateNisn('   ').valid, false);
  assert.equal(normalizeAndValidateNisn('123').valid, false);
  assert.equal(normalizeAndValidateNisn('0098765432<script>').valid, false);

  const ok = normalizeAndValidateNisn(' 0098-7654 32 ');
  assert.equal(ok.valid, true);
  assert.equal(ok.normalized, '0098765432');
});

test('isScreenshotShortcutEvent detects PrintScreen, macOS/Windows snip, print, save, and DevTools', () => {
  assert.equal(isScreenshotShortcutEvent({ key: 'PrintScreen' }), true);
  assert.equal(isScreenshotShortcutEvent({ metaKey: true, shiftKey: true, key: '4' }), true);
  assert.equal(isScreenshotShortcutEvent({ ctrlKey: true, shiftKey: true, key: 'S' }), true);
  assert.equal(isScreenshotShortcutEvent({ ctrlKey: true, key: 'p' }), true);
  assert.equal(isScreenshotShortcutEvent({ key: 'F12' }), true);
  assert.equal(isScreenshotShortcutEvent({ key: 'ArrowRight' }), false);
});
