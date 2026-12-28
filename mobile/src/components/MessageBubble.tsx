import { StyleSheet, Text, View } from 'react-native';

import { colors, spacing, typography } from '@/theme';
import type { MessageStatus } from '@/types/contracts';

export interface MessageBubbleProps {
  text: string;
  isOwn: boolean;
  sentAtLabel?: string;
  status?: MessageStatus;
  senderName?: string;
}

const STATUS_LABEL: Record<MessageStatus, string> = {
  LOCAL_PENDING: 'Đang gửi...',
  SENT_SERVER: 'Đã gửi',
  READ: 'Đã xem',
  ERROR: 'Gửi lỗi',
};

/**
 * Component dùng chung (W2-IOS-02 – Nhóm 11 phụ trách hoàn thiện giao diện).
 * Theme: Teal / Mint / Cream
 */
export function MessageBubble({
  text,
  isOwn,
  sentAtLabel,
  status,
  senderName,
}: MessageBubbleProps) {
  const isError = isOwn && status === 'ERROR';
  const isRead = isOwn && status === 'READ';

  return (
    <View style={[styles.container, isOwn ? styles.alignRight : styles.alignLeft]}>
      {!isOwn && senderName ? (
        <Text style={styles.sender}>{senderName}</Text>
      ) : null}

      <View
        style={[
          styles.bubble,
          isOwn ? styles.ownBubble : styles.otherBubble,
          isError ? styles.errorBubble : null,
        ]}
      >
        <Text style={[styles.text, isOwn ? styles.ownText : styles.otherText]}>
          {text}
        </Text>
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
    paddingHorizontal: 14,
    paddingVertical: 10,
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
  text: {
    fontSize: typography.body,
    lineHeight: 20,
  },
  ownText: {
    color: '#FFFFFF',
  },
  otherText: {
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