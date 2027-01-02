import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { radius, spacing, typography } from '@/theme';

import { chatPalette } from './chatTheme';
import { formatMessageTime } from './messageTimeline';
import { formatMissedCallLabel, type MissedCallItem } from './missedCall';

export interface MissedCallRowProps {
  item: MissedCallItem;
}

const MISSED_INCOMING_BG = '#FEF2F2';
const MISSED_INCOMING_BORDER = '#FECACA';
const MISSED_INCOMING_INK = '#B91C1C';

/**
 * Dòng thông báo hệ thống hiển thị cuộc gọi nhỡ ngay trong khung chat (`W4-AND-08`).
 */
export function MissedCallRow({ item }: MissedCallRowProps) {
  const label = formatMissedCallLabel(item);
  const timeLabel = formatMessageTime(item.endedAt);
  const iconName = item.media === 'VIDEO' ? 'videocam-outline' : 'call-outline';
  const accentColor = item.isIncoming ? MISSED_INCOMING_INK : chatPalette.directText;

  return (
    <View style={styles.container}>
      <View
        testID="chat-missed-call-row"
        accessibilityRole="text"
        accessibilityLabel={timeLabel ? `${label} lúc ${timeLabel}` : label}
        style={[
          styles.pill,
          item.isIncoming ? styles.pillIncoming : styles.pillOutgoing,
        ]}
      >
        <Ionicons name={iconName} size={15} color={accentColor} />
        <Text
          style={[
            styles.label,
            item.isIncoming ? styles.labelIncoming : styles.labelOutgoing,
          ]}
        >
          {label}
        </Text>
        {timeLabel ? <Text style={styles.time}>{timeLabel}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    marginVertical: 6,
    paddingHorizontal: spacing.md,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    maxWidth: '92%',
  },
  pillIncoming: {
    backgroundColor: MISSED_INCOMING_BG,
    borderColor: MISSED_INCOMING_BORDER,
  },
  pillOutgoing: {
    backgroundColor: chatPalette.surfaceTint,
    borderColor: chatPalette.border,
  },
  label: {
    fontSize: typography.caption,
    fontWeight: '600',
    flexShrink: 1,
  },
  labelIncoming: {
    color: MISSED_INCOMING_INK,
  },
  labelOutgoing: {
    color: chatPalette.directText,
  },
  time: {
    fontSize: typography.caption,
    color: chatPalette.inkMuted,
  },
});
