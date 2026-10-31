import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Page images of the REAL render of a published artifact version. Written next to the profile
// (never inside the artifact bytes) and bound by hash: the manifest names the DOCX and PDF the
// pages came from, so a preview can never be shown for a different version.

export interface PreviewManifest {
  readonly schemaVersion: 1;
  readonly artifactId: string;
  readonly artifactSha256: string;
  readonly pdfSha256: string;
  readonly scale: number;
  readonly pages: readonly { number: number; sha256: string; bytes: number }[];
}

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

export function previewDirectory(profileRoot: string, artifactId: string): string {
  if (!uuid.test(artifactId)) throw new Error('INVALID_REQUEST');
  if (lstatSync(profileRoot).isSymbolicLink()) throw new Error('PROFILE_REPARSE_POINT');
  return join(profileRoot, 'previews', artifactId);
}

export async function writePreviews(input: {
  profileRoot: string;
  artifactId: string;
  artifactSha256: string;
  pdf: Buffer;
  scale?: number;
  maxPages?: number;
}): Promise<PreviewManifest> {
  const scale = input.scale ?? 1.2;
  const directory = previewDirectory(input.profileRoot, input.artifactId);
  mkdirSync(directory, { recursive: true });
  const { createCanvas } = await import('@napi-rs/canvas');
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loading = pdfjs.getDocument({ data: new Uint8Array(input.pdf), enableXfa: false, verbosity: 0 });
  const document = await loading.promise;
  try {
    const pages: { number: number; sha256: string; bytes: number }[] = [];
    const count = Math.min(document.numPages, input.maxPages ?? 200);
    for (let number = 1; number <= count; number++) {
      const page = await document.getPage(number);
      const viewport = page.getViewport({ scale });
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      await page.render({ canvas: canvas as never, canvasContext: canvas.getContext('2d') as never, viewport }).promise;
      const png = canvas.toBuffer('image/png');
      writeFileSync(join(directory, `page-${number}.png`), png);
      pages.push({ number, sha256: createHash('sha256').update(png).digest('hex'), bytes: png.length });
      page.cleanup();
    }
    const manifest: PreviewManifest = {
      schemaVersion: 1,
      artifactId: input.artifactId,
      artifactSha256: input.artifactSha256,
      pdfSha256: createHash('sha256').update(input.pdf).digest('hex'),
      scale,
      pages,
    };
    // The manifest is written last: a directory without it is an incomplete preview.
    writeFileSync(join(directory, 'manifest.json'), JSON.stringify(manifest));
    return manifest;
  } finally {
    await loading.destroy();
  }
}
