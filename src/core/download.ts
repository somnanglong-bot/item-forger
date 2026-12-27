import { exportBundleToZipBlob } from './generators/modGenerator';

export async function downloadZip(
  filename: string,
  files: Record<string, string>,
  binaryAssets: Record<string, Uint8Array>,
): Promise<void> {
  const url = URL.createObjectURL(await exportBundleToZipBlob(files, binaryAssets));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  // Some browsers read the URL after click() returns.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
