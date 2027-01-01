import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

export const ALLOWED_DOC_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
];

export interface PickedDocument {
  uri: string;
  name: string;
  mimeType: string;
  size?: number;
}

/**
 * Mở trình chọn tệp trên iOS/Android, chỉ lọc PDF, DOCX, XLSX.
 */
export async function pickDocumentFile(): Promise<PickedDocument | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ALLOWED_DOC_MIME_TYPES,
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || !result.assets?.length) {
    return null;
  }

  const asset = result.assets[0];
  return {
    uri: asset.uri,
    name: asset.name,
    mimeType: asset.mimeType ?? 'application/octet-stream',
    size: asset.size,
  };
}

/**
 * Tải tệp từ URL về cache rồi mở bằng trình xem / Share Sheet trên iOS.
 */
export async function openRemoteDocument(
  fileUrl: string,
  fileName: string,
  mimeType?: string,
  bearerToken?: string,
): Promise<void> {
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('Thiết bị không hỗ trợ mở/chia sẻ tệp.');
  }

  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const targetUri = `${FileSystem.cacheDirectory}${safeName}`;

  const downloadResult = await FileSystem.downloadAsync(
    fileUrl,
    targetUri,
    bearerToken
      ? { headers: { Authorization: `Bearer ${bearerToken}`, 'bypass-tunnel-reminder': 'true' } }
      : undefined,
  );

  if (downloadResult.status < 200 || downloadResult.status >= 300) {
    throw new Error(`Không tải được tệp (HTTP ${downloadResult.status}).`);
  }

  await Sharing.shareAsync(downloadResult.uri, {
    mimeType: mimeType ?? 'application/octet-stream',
    dialogTitle: fileName,
  });
}
