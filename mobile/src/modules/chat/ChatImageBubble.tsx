import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { getAccessToken, refreshAccessToken } from '@/modules/auth';
import { colors, radius, spacing, typography } from '@/theme';
import type { MessageStatus } from '@/types/contracts';

import type { ChatAttachmentRef } from './attachmentMessage';
import {
  fetchAuthenticatedImageDataUri,
  getCachedAttachmentImageUri,
} from './attachmentUpload';
import { chatPalette } from './chatTheme';

export interface ChatImageBubbleProps {
  attachment: ChatAttachmentRef;
  caption?: string;
  isOwn: boolean;
  senderName?: string;
  sentAtLabel?: string;
  status?: MessageStatus;
  onPressImage: (resolvedUri: string) => void;
}

const STATUS_LABEL: Record<MessageStatus, string> = {
  LOCAL_PENDING: 'Đang gửi...',
  SENT_SERVER: 'Đã gửi',
  READ: 'Đã xem',
  ERROR: 'Gửi lỗi',
};

/**
 * Bong bóng tin nhắn ảnh (`W3-IOS-12`).
 * - Tải ảnh qua endpoint bảo vệ `GET /api/v1/attachments/{id}/download` (gửi Bearer token qua header, KHÔNG lộ JWT lên URL).
 * - Hiển thị tức thì ảnh vừa gửi từ cache cục bộ.
 * - Nhấn vào ảnh để mở `ImageViewerModal` (`W3-IOS-15`).
 */
export function ChatImageBubble({
  attachment,
  caption,
  isOwn,
  senderName,
  sentAtLabel,
  status,
  onPressImage,
}: ChatImageBubbleProps) {
  const [imageUri, setImageUri] = useState<string | null>(() =>
    getCachedAttachmentImageUri(attachment.id),
  );
  const [loading, setLoading] = useState<boolean>(() => !getCachedAttachmentImageUri(attachment.id));
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const cached = getCachedAttachmentImageUri(attachment.id);
    if (cached && reloadKey === 0) {
      setImageUri(cached);
      setLoading(false);
      setErrorMessage(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setErrorMessage(null);

    fetchAuthenticatedImageDataUri(attachment.id, {
      getAccessToken,
      refreshAccessToken,
      fallbackContentType: attachment.contentType,
    })
      .then((uri) => {
        if (cancelled) return;
        setImageUri(uri);
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setImageUri(null);
        setLoading(false);
        setErrorMessage(
          error instanceof Error ? error.message : 'Không thể tải ảnh.',
        );
      });

    return () => {
      cancelled = true;
    };
  }, [attachment.contentType, attachment.id, reloadKey]);

  const handleRetry = useCallback(() => {
    setReloadKey((prev) => prev + 1);
  }, []);

  const isError = isOwn && status === 'ERROR';
  const isRead = isOwn && status === 'READ';

  return (
    <View style={[styles.container, isOwn ? styles.alignRight : styles.alignLeft]}>
      {!isOwn && senderName ? <Text style={styles.sender}>{senderName}</Text> : null}

      <View
        style={[
          styles.bubble,
          isOwn ? styles.ownBubble : styles.otherBubble,
          isError ? styles.errorBubble : null,
        ]}
      >
        <View style={styles.mediaFrame}>
          {loading ? (
            <View testID={`chat-image-loading-${attachment.id}`} style={styles.placeholder}>
              <ActivityIndicator
                size="small"
                color={isOwn ? '#FFFFFF' : chatPalette.primary}
              />
              <Text style={[styles.placeholderText, isOwn && styles.ownMetaText]}>
                Đang tải ảnh...
              </Text>
            </View>
          ) : imageUri && !errorMessage ? (
            <Pressable
              testID={`chat-image-preview-${attachment.id}`}
              accessibilityRole="imagebutton"
              accessibilityLabel={`Xem ảnh ${attachment.fileName}`}
              onPress={() => onPressImage(imageUri)}
              style={({ pressed }) => [pressed && styles.imagePressed]}
            >
              <Image
                source={{ uri: imageUri }}
                style={styles.image}
                resizeMode="cover"
                onError={() => {
                  setImageUri(null);
                  setErrorMessage('Không thể hiển thị ảnh này.');
                }}
              />
            </Pressable>
          ) : (
            <View testID={`chat-image-error-${attachment.id}`} style={styles.placeholder}>
              <Ionicons
                name="image-outline"
                size={24}
                color={isOwn ? '#E2F2F0' : chatPalette.inkMuted}
              />
              <Text
                style={[styles.placeholderText, isOwn && styles.ownMetaText]}
                numberOfLines={2}
              >
                {errorMessage ?? 'Không thể tải ảnh'}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={handleRetry}
                style={({ pressed }) => [
                  styles.retryBtn,
                  isOwn ? styles.retryBtnOwn : styles.retryBtnOther,
                  pressed && styles.imagePressed,
                ]}
              >
                <Text style={[styles.retryBtnText, isOwn && styles.retryBtnTextOwn]}>
                  Thử lại
                </Text>
              </Pressable>
            </View>
          )}
        </View>

        {caption ? (
          <Text style={[styles.caption, isOwn ? styles.ownCaption : styles.otherCaption]}>
            {caption}
          </Text>
        ) : null}
      </View>

      <View style={styles.metaRow}>
        {sentAtLabel ? <Text style={styles.meta}>{sentAtLabel}</Text> : null}
        {isOwn && status ? (
          <Text
            style={[
              styles.meta,
              isRead ? styles.readMeta : null,
              isError ? styles.errorMeta : null,
            ]}
          >
            {STATUS_LABEL[status]}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    maxWidth: '80%',
    marginVertical: spacing.xs,
  },
  alignRight: {
    alignSelf: 'flex-end',
    alignItems: 'flex-end',
  },
  alignLeft: {
    alignSelf: 'flex-start',
    alignItems: 'flex-start',
  },
  sender: {
    fontSize: typography.caption,
    color: '#637375',
    marginBottom: 4,
    marginLeft: 4,
  },
  bubble: {
    borderRadius: 18,
    padding: 6,
    overflow: 'hidden',
  },
  ownBubble: {
    backgroundColor: '#24615F',
    borderBottomRightRadius: 4,
  },
  otherBubble: {
    backgroundColor: '#EBF3F2',
    borderBottomLeftRadius: 4,
  },
  errorBubble: {
    borderWidth: 1,
    borderColor: colors.danger,
  },
  mediaFrame: {
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: 'rgba(15, 23, 42, 0.06)',
  },
  image: {
    width: 220,
    height: 165,
  },
  imagePressed: {
    opacity: 0.85,
  },
  placeholder: {
    width: 220,
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    gap: 6,
  },
  placeholderText: {
    fontSize: typography.caption,
    color: chatPalette.inkSecondary,
    textAlign: 'center',
  },
  ownMetaText: {
    color: '#E2F2F0',
  },
  retryBtn: {
    marginTop: 2,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  retryBtnOwn: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  retryBtnOther: {
    backgroundColor: chatPalette.surface,
    borderWidth: 1,
    borderColor: chatPalette.borderStrong,
  },
  retryBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: chatPalette.primary,
  },
  retryBtnTextOwn: {
    color: '#FFFFFF',
  },
  caption: {
    fontSize: typography.body,
    lineHeight: 20,
    paddingHorizontal: 8,
    paddingTop: 6,
    paddingBottom: 4,
  },
  ownCaption: {
    color: '#FFFFFF',
  },
  otherCaption: {
    color: '#2D3739',
  },
  metaRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: 4,
    paddingHorizontal: 4,
  },
  meta: {
    fontSize: 11,
    color: '#829395',
  },
  readMeta: {
    color: '#24615F',
    fontWeight: '600',
  },
  errorMeta: {
    color: colors.danger,
    fontWeight: '600',
  },
});
