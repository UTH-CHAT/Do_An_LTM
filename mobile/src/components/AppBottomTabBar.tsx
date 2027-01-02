import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { ComponentProps } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { typography } from '@/theme';

export type AppTabKey =
  | 'conversations'
  | 'contacts'
  | 'calls'
  | 'calendar'
  | 'files'
  | 'profile';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

interface TabItem {
  key: AppTabKey;
  label: string;
  icon: IoniconName;
  activeIcon: IoniconName;
}

const TAB_ITEMS: readonly TabItem[] = [
  {
    key: 'conversations',
    label: 'Trò chuyện',
    icon: 'chatbubble-ellipses-outline',
    activeIcon: 'chatbubble-ellipses',
  },
  {
    key: 'contacts',
    label: 'Danh bạ',
    icon: 'people-outline',
    activeIcon: 'people',
  },
  {
    key: 'calls',
    label: 'Cuộc gọi',
    icon: 'call-outline',
    activeIcon: 'call',
  },
  {
    key: 'calendar',
    label: 'Lịch',
    icon: 'calendar-outline',
    activeIcon: 'calendar',
  },
  {
    key: 'files',
    label: 'Tệp',
    icon: 'document-text-outline',
    activeIcon: 'document-text',
  },
  {
    key: 'profile',
    label: 'Cá nhân',
    icon: 'person-outline',
    activeIcon: 'person',
  },
];

const ACTIVE_COLOR = '#24615F';
const INACTIVE_COLOR = '#6F8082';

export interface AppBottomTabBarProps {
  activeTab: AppTabKey;
}

/**
 * Thanh điều hướng dưới cùng đồng bộ theo mẫu thiết kế mobile (W3-AND-04).
 * Hiện đã nối hai tab chính: Trò chuyện (`/(app)/conversations`) và Cá nhân (`/(app)/profile`).
 */
export function AppBottomTabBar({ activeTab }: AppBottomTabBarProps) {
  const router = useRouter();

  function handlePress(tab: TabItem) {
    if (tab.key === activeTab) {
      return;
    }

    if (tab.key === 'conversations') {
      router.replace('/(app)/conversations');
      return;
    }

    if (tab.key === 'profile') {
      router.replace('/(app)/profile');
      return;
    }

    // Lối vào tạm thời cho W4-AND-02 tới khi W4-AND-01 (Danh sách bạn bè) tiếp quản tab Danh bạ.
    if (tab.key === 'contacts') {
      router.push('/(app)/add-friend');
      return;
    }

    Alert.alert(tab.label, 'Tính năng đang được phát triển và sẽ sớm ra mắt.');
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <View style={styles.bar}>
        {TAB_ITEMS.map((tab) => {
          const isActive = tab.key === activeTab;
          const tint = isActive ? ACTIVE_COLOR : INACTIVE_COLOR;

          return (
            <Pressable
              key={tab.key}
              testID={`bottom-tab-${tab.key}`}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected: isActive }}
              onPress={() => handlePress(tab)}
              style={({ pressed }) => [styles.tabItem, pressed && styles.tabPressed]}
            >
              <Ionicons
                name={isActive ? tab.activeIcon : tab.icon}
                size={22}
                color={tint}
              />
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.1}
                style={[styles.tabLabel, isActive ? styles.tabLabelActive : styles.tabLabelInactive]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#DCE9E7',
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 58,
    paddingTop: 6,
    paddingBottom: 6,
    paddingHorizontal: 2,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 2,
  },
  tabPressed: {
    opacity: 0.65,
  },
  tabLabel: {
    fontSize: typography.caption - 2,
  },
  tabLabelActive: {
    color: ACTIVE_COLOR,
    fontWeight: '700',
  },
  tabLabelInactive: {
    color: INACTIVE_COLOR,
    fontWeight: '500',
  },
});