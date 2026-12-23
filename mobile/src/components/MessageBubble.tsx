import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing, typography } from '@/theme';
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
  ERROR: 'Gửi lỗi',
};

/**
 * Component dùng chung (W2-IOS-02 — Nhóm 11 phụ trách hoàn thiện giao diện).
 */
export function MessageBubble({
  text,
  isOwn,
  sentAtLabel,
  status,
  senderName,
}: MessageBubbleProps) {
  return (
    <View style={[styles.container, isOwn ? styles.alignRight : styles.alignLeft]}>
      {!isOwn && senderName ? <Text style={styles.sender}>{senderName}</Text> : null}
      <View style={[styles.bubble, isOwn ? styles.ownBubble : styles.otherBubble]}>
        <Text style={[styles.text, isOwn ? styles.ownText : styles.otherText]}>{text}</Text>
      </View>
      <View style={styles.metaRow}>
        {sentAtLabel ? <Text style={styles.meta}>{sentAtLabel}</Text> : null}
        {isOwn && status ? <Text style={styles.meta}>{STATUS_LABEL[status]}</Text> : null}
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
    color: colors.textSecondary,
    marginBottom: 2,
  },
  bubble: {
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  ownBubble: {
    backgroundColor: colors.bubbleOwn,
  },
  otherBubble: {
    backgroundColor: colors.bubbleOther,
    borderWidth: 1,
    borderColor: colors.border,
  },
  text: {
    fontSize: typography.body,
  },
  ownText: {
    color: colors.textInverse,
  },
  otherText: {
    color: colors.textPrimary,
  },
  metaRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: 2,
  },
  meta: {
    fontSize: typography.caption,
    color: colors.textSecondary,
  },
});
