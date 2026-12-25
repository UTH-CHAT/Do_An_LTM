import { Image, StyleSheet, Text, View } from 'react-native';

import { radius } from '@/theme';

export interface AvatarProps {
  name: string;
  size?: number;
  uri?: string | null;
  isOnline?: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Component dùng chung (W2-IOS-02 – Nhóm 11 phụ trách hoàn thiện giao diện).
 * Theme: Teal / Mint / Cream
 */
export function Avatar({ name, size = 40, uri, isOnline }: AvatarProps) {
  const dotSize = Math.max(10, Math.round(size * 0.28));

  return (
    <View style={{ width: size, height: size }}>
      <View
        style={[
          styles.circle,
          { width: size, height: size, borderRadius: radius.pill },
        ]}
      >
        {uri ? (
          <Image
            source={{ uri }}
            style={{ width: size, height: size, borderRadius: radius.pill }}
          />
        ) : (
          <Text
            style={[
              styles.initials,
              { fontSize: Math.max(12, Math.round(size * 0.36)) },
            ]}
          >
            {getInitials(name)}
          </Text>
        )}
      </View>

      {isOnline ? (
        <View
          style={[
            styles.onlineDot,
            {
              width: dotSize,
              height: dotSize,
              borderRadius: radius.pill,
            },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    backgroundColor: '#D4E7E4',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  initials: {
    color: '#24615F',
    fontWeight: '700',
  },
  onlineDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    backgroundColor: '#22C55E',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
});