export function decodeBase64ToUint8Array(base64: string): Uint8Array {
  const cleaned = String(base64 || '')
    .replace(/^data:[^;]+;base64,/, '')
    .replace(/\s+/g, '');
  if (!cleaned) {
    return new Uint8Array(0);
  }
  if (typeof atob === 'function') {
    const binary = atob(cleaned);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  return new Uint8Array(Buffer.from(cleaned, 'base64'));
}

export async function renderPdfBase64ToPngDataUrls(
  pdfBase64: string,
  scale = 2
): Promise<string[]> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return [];
  }

  const bytes = decodeBase64ToUint8Array(pdfBase64);
  if (bytes.byteLength === 0) {
    return [];
  }

  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = '/assets/pdf.worker.min.mjs';

  const loadingTask = pdfjsLib.getDocument({
    data: bytes,
    useSystemFonts: true,
  });

  const pageDataUrls: string[] = [];

  try {
    const pdf = await loadingTask.promise;
    const safeScale = Math.max(1, Math.min(3, Number.isFinite(scale) ? scale : 2));
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      try {
        const viewport = page.getViewport({ scale: safeScale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }

        await page.render({
          canvas,
          viewport,
        }).promise;

        pageDataUrls.push(canvas.toDataURL('image/png'));
        canvas.width = 0;
        canvas.height = 0;
      } finally {
        page.cleanup();
      }
    }
    await pdf.cleanup();
  } finally {
    await loadingTask.destroy();
  }

  return pageDataUrls;
}
