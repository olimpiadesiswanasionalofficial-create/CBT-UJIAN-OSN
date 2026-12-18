import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { decodeBase64ToUint8Array, renderPdfBase64ToPngDataUrls } from './pdf-preview-renderer';

describe('pdf-preview-renderer', () => {
  it('decodes standard base64 and data-URL base64 payloads into exact bytes', () => {
    const sample = Buffer.from('%PDF-1.7\nhello', 'utf8').toString('base64');
    const direct = decodeBase64ToUint8Array(sample);
    const withPrefix = decodeBase64ToUint8Array(`data:application/pdf;base64, ${sample}\n`);

    assert.equal(Buffer.from(direct).toString('utf8'), '%PDF-1.7\nhello');
    assert.deepEqual(direct, withPrefix);
  });

  it('returns empty array safely for empty input or non-browser SSR environment', async () => {
    assert.equal(decodeBase64ToUint8Array('').byteLength, 0);
    const pages = await renderPdfBase64ToPngDataUrls(
      Buffer.from('%PDF-1.7', 'utf8').toString('base64')
    );
    assert.deepEqual(pages, []);
  });
});
