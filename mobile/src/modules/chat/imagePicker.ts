import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import {
  normalizeAttachmentCandidate,
  type UploadFileCandidate,
} from './attachmentUpload';

/**
 * Tiện ích chọn ảnh từ thư viện hoặc chụp ảnh bằng máy ảnh (`W3-IOS-12`).
 * Luôn bắt lỗi & kiểm tra quyền đầy đủ để từ chối quyền không bao giờ làm văng app.
 */

export type PickImageResult =
  | { status: 'picked'; asset: UploadFileCandidate }
  | { status: 'canceled' }
  | {
      status: 'permission-denied';
      source: 'library' | 'camera';
      message: string;
      canAskAgain: boolean;
    }
  | { status: 'error'; message: string };

const LIBRARY_DENIED_MESSAGE =
  'Bạn đã từ chối quyền truy cập thư viện ảnh. Vui lòng bật quyền Ảnh trong Cài đặt thiết bị để gửi ảnh.';
const CAMERA_DENIED_MESSAGE =
  'Bạn đã từ chối quyền sử dụng máy ảnh. Vui lòng bật quyền Camera trong Cài đặt thiết bị để chụp ảnh.';

function inferFileName(asset: ImagePicker.ImagePickerAsset): string {
  if (asset.fileName && asset.fileName.trim()) {
    return asset.fileName.trim();
  }

  const uriPath = asset.uri.split('?')[0] ?? '';
  const basename = uriPath.split('/').pop()?.trim();
  if (basename && basename.includes('.')) {
    return basename;
  }

  const mime = asset.mimeType?.toLowerCase() ?? '';
  const ext =
    mime === 'image/png'
      ? 'png'
      : mime === 'image/webp'
        ? 'webp'
        : mime === 'image/gif'
          ? 'gif'
          : 'jpg';
  return `photo-${Date.now()}.${ext}`;
}

function buildPickedResult(asset: ImagePicker.ImagePickerAsset): PickImageResult {
  const candidate: UploadFileCandidate = {
    uri: asset.uri,
    fileName: inferFileName(asset),
    mimeType: asset.mimeType ?? 'image/jpeg',
    size: typeof asset.fileSize === 'number' ? asset.fileSize : undefined,
  };

  try {
    const normalized = normalizeAttachmentCandidate(candidate, 'image');
    return {
      status: 'picked',
      asset: {
        uri: normalized.uri,
        fileName: normalized.fileName,
        mimeType: normalized.mimeType,
        size: candidate.size,
      },
    };
  } catch (error) {
    return {
      status: 'error',
      message:
        error instanceof Error
          ? error.message
          : 'Chỉ hỗ trợ ảnh định dạng JPG, JPEG, PNG, WEBP hoặc GIF (tối đa 20 MB).',
    };
  }
}

export async function pickImageFromLibrary(): Promise<PickImageResult> {
  try {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      return {
        status: 'permission-denied',
        source: 'library',
        message: LIBRARY_DENIED_MESSAGE,
        canAskAgain: permission.canAskAgain,
      };
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 0.85,
      ...(Platform.OS === 'ios'
        ? {
            preferredAssetRepresentationMode:
              ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
          }
        : {}),
    });

    if (result.canceled || !result.assets || result.assets.length === 0) {
      return { status: 'canceled' };
    }

    return buildPickedResult(result.assets[0]);
  } catch {
    return {
      status: 'error',
      message: 'Không thể mở thư viện ảnh trên thiết bị này. Vui lòng thử lại.',
    };
  }
}

export async function captureImageFromCamera(): Promise<PickImageResult> {
  try {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      return {
        status: 'permission-denied',
        source: 'camera',
        message: CAMERA_DENIED_MESSAGE,
        canAskAgain: permission.canAskAgain,
      };
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 0.85,
    });

    if (result.canceled || !result.assets || result.assets.length === 0) {
      return { status: 'canceled' };
    }

    return buildPickedResult(result.assets[0]);
  } catch {
    return {
      status: 'error',
      message: 'Không thể mở máy ảnh trên thiết bị này.',
    };
  }
}
