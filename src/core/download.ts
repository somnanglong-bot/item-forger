import { noticeDialog } from './dialog';
import { exportBundleToZipBlob } from './generators/modGenerator';
import { t } from './i18n';

interface ArtifactDownloads {
  save(request: { filename: string; data: Blob }): Promise<unknown>;
}

interface ArtifactHost {
  use(name: 'downloads'): Promise<ArtifactDownloads | null>;
}

/** Present only when the app is published as a Claude artifact, where ordinary downloads are blocked. */
const artifactHost = typeof window === 'undefined' ? undefined : (window as { claude?: ArtifactHost }).claude;
const artifactDownloads = artifactHost?.use?.('downloads').catch(() => null);

async function saveFromArtifact(filename: string, data: Blob): Promise<void> {
  try {
    const downloads = await artifactDownloads;
    if (!downloads) throw new Error('unavailable');
    await downloads.save({ filename, data });
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === 'declined') return;
    await noticeDialog(
      code === 'rate_limited'
        ? t('Đang có một yêu cầu tải khác. Chờ một lát rồi thử lại.', 'Another download is still waiting. Try again in a moment.')
        : t('Không tải được tệp ở đây. Hãy mở trang này trong trình duyệt rồi thử lại.', 'The file could not be saved here. Open this page in a browser and try again.'),
    );
  }
}

export async function downloadZip(
  filename: string,
  files: Record<string, string>,
  binaryAssets: Record<string, Uint8Array>,
): Promise<void> {
  const blob = await exportBundleToZipBlob(files, binaryAssets);
  if (artifactDownloads) return saveFromArtifact(filename, blob);

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  // Some browsers read the URL after click() returns.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
