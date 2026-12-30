import { Ionicons } from '@expo/vector-icons';
import { useState, type ComponentProps } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components';
import { radius, spacing, typography } from '@/theme';

import type { CurrentUser, UserRole } from './types';

const profilePalette = {
  primary: '#24615F',
  canvas: '#F3F8F7',
  surface: '#FFFFFF',
  surfaceTint: '#EBF3F2',
  border: '#E5EEEC',
  ink: '#1C2A2B',
  inkSecondary: '#5B6E70',
  inkMuted: '#829395',
  chevron: '#94A3A8',
  warningBg: '#FEF3C7',
  warningBorder: '#FDE68A',
  warningText: '#92400E',
  errorBg: '#FEE2E2',
  errorBorder: '#FECACA',
  errorText: '#991B1B',
  logoutBg: '#FEF2F2',
  logoutBorder: '#FECACA',
  logoutText: '#DC2626',
} as const;

const ROLE_LABELS: Record<UserRole, string> = {
  STUDENT: 'Sinh viên',
  LECTURER: 'Giảng viên',
  STAFF: 'Nhân viên',
  ADMIN: 'Quản trị viên',
  SYSTEM_ADMIN: 'Quản trị hệ thống',
};

type IoniconName = ComponentProps<typeof Ionicons>['name'];

interface MenuEntry {
  key: 'account' | 'notifications' | 'privacy' | 'storage' | 'help' | 'theme';
  label: string;
  icon: IoniconName;
}

const MENU_ENTRIES: readonly MenuEntry[] = [
  { key: 'account', label: 'Thông tin tài khoản', icon: 'person-circle-outline' },
  {
    key: 'notifications',
    label: 'Cài đặt thông báo & âm thanh',
    icon: 'notifications-outline',
  },
  { key: 'privacy', label: 'Quyền riêng tư & Bảo mật', icon: 'shield-checkmark-outline' },
  { key: 'storage', label: 'Tệp đã lưu & Quản lý dung lượng', icon: 'document-outline' },
  { key: 'help', label: 'Hỗ trợ & Trợ giúp', icon: 'help-circle-outline' },
  { key: 'theme', label: 'Cài đặt giao diện (Sáng / Tối)', icon: 'sunny-outline' },
];

export interface ProfileScreenProps {
  user: CurrentUser | null;
  loading?: boolean;
  syncing?: boolean;
  refreshing?: boolean;
  error?: string | null;
  isFromCache?: boolean;
  isLoggingOut?: boolean;
  onRefresh: () => void;
  onRetry: () => void;
  onLogout: () => void;
}

function formatRoleSubtitle(user: CurrentUser): string {
  const roleLabel = user.roles.map((role) => ROLE_LABELS[role]).join(', ');
  if (user.roles.includes('STUDENT')) {
    return `${roleLabel} - MSSV: ${user.identifier}`;
  }
  return `${roleLabel} - ${user.identifier}`;
}

interface DetailRowProps {
  label: string;
  value: string;
  selectable?: boolean;
  isLast?: boolean;
}

function DetailRow({ label, value, selectable = false, isLast = false }: DetailRowProps) {
  return (
    <View style={[styles.detailRow, !isLast && styles.detailRowBorder]}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue} selectable={selectable}>
        {value}
      </Text>
    </View>
  );
}

/**
 * Màn hình cá nhân sát mẫu `08 - CÁ NHÂN` (W3-AND-04):
 * dữ liệu tài khoản (tên, MSSV/tên đăng nhập, vai trò, mã tài khoản) lấy từ GET /api/v1/users/me.
 */
export function ProfileScreen({
  user,
  loading = false,
  syncing = false,
  refreshing = false,
  error = null,
  isFromCache = false,
  isLoggingOut = false,
  onRefresh,
  onRetry,
  onLogout,
}: ProfileScreenProps) {
  const [accountExpanded, setAccountExpanded] = useState(false);

  function handleEditPress() {
    Alert.alert('Chỉnh sửa hồ sơ', 'Tính năng chỉnh sửa hồ sơ hiện chưa khả dụng.');
  }

  function handleMenuPress(entry: MenuEntry) {
    if (entry.key === 'account') {
      setAccountExpanded((prev) => !prev);
      return;
    }
    Alert.alert(entry.label, 'Tính năng đang được phát triển và sẽ sớm ra mắt.');
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'right', 'left']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Cá nhân</Text>
        <Pressable
          testID="profile-edit-button"
          accessibilityRole="button"
          accessibilityLabel="Chỉnh sửa hồ sơ"
          disabled={isLoggingOut}
          onPress={handleEditPress}
          style={({ pressed }) => [styles.editButton, pressed && styles.pressed]}
        >
          <Ionicons name="create-outline" size={23} color={profilePalette.primary} />
        </Pressable>
      </View>

      {loading && !user ? (
        <View testID="profile-loading" style={styles.centeredBox}>
          <ActivityIndicator size="large" color={profilePalette.primary} />
          <Text style={styles.stateTitle}>Đang tải thông tin tài khoản...</Text>
          <Text style={styles.stateSubtitle}>Đang lấy dữ liệu mới nhất từ máy chủ.</Text>
        </View>
      ) : !user ? (
        <View testID="profile-error" style={styles.centeredBox}>
          <View style={styles.errorCircle}>
            <Ionicons name="warning-outline" size={28} color={profilePalette.errorText} />
          </View>
          <Text style={styles.stateTitle}>Không tải được hồ sơ</Text>
          <Text style={styles.stateSubtitle}>
            {error ?? 'Không thể lấy thông tin tài khoản lúc này. Vui lòng thử lại.'}
          </Text>
          <View style={styles.stateActions}>
            <Pressable
              testID="profile-retry-button"
              accessibilityRole="button"
              onPress={onRetry}
              style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}
            >
              <Text style={styles.retryButtonText}>Thử lại</Text>
            </Pressable>
            <Pressable
              testID="logout-button"
              accessibilityRole="button"
              disabled={isLoggingOut}
              onPress={onLogout}
              style={({ pressed }) => [
                styles.logoutButton,
                pressed && !isLoggingOut && styles.pressed,
                isLoggingOut && styles.disabled,
              ]}
            >
              {isLoggingOut ? (
                <ActivityIndicator color={profilePalette.logoutText} size="small" />
              ) : (
                <Text style={styles.logoutButtonText}>Đăng xuất</Text>
              )}
            </Pressable>
          </View>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[profilePalette.primary]}
              tintColor={profilePalette.primary}
            />
          }
        >
          <View style={styles.heroSection}>
            <Avatar name={user.displayName} size={88} />
            <Text testID="profile-display-name" style={styles.displayName} selectable>
              {user.displayName}
            </Text>
            <Text testID="profile-identifier-subtitle" style={styles.subtitle} selectable>
              {formatRoleSubtitle(user)}
            </Text>
            {syncing ? (
              <View style={styles.syncInline}>
                <ActivityIndicator size="small" color={profilePalette.primary} />
                <Text style={styles.syncInlineText}>Đang đồng bộ...</Text>
              </View>
            ) : null}
          </View>

          {error ? (
            <View testID="profile-error-banner" style={styles.warningBanner}>
              <Ionicons
                name="warning-outline"
                size={18}
                color={profilePalette.warningText}
                style={styles.bannerIcon}
              />
              <View style={styles.bannerTextWrap}>
                <Text style={styles.warningText}>{error}</Text>
                <Pressable
                  testID="profile-retry-button"
                  accessibilityRole="button"
                  onPress={onRetry}
                  style={({ pressed }) => [styles.retryLink, pressed && styles.pressed]}
                >
                  <Text style={styles.retryLinkText}>Thử lại</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          <View style={styles.menuCard}>
            {MENU_ENTRIES.map((entry, index) => {
              const isLast = index === MENU_ENTRIES.length - 1;
              const isAccount = entry.key === 'account';

              return (
                <View key={entry.key}>
                  <Pressable
                    testID={`profile-menu-${entry.key}`}
                    accessibilityRole="button"
                    accessibilityState={isAccount ? { expanded: accountExpanded } : undefined}
                    onPress={() => handleMenuPress(entry)}
                    style={({ pressed }) => [
                      styles.menuRow,
                      (!isLast || (isAccount && accountExpanded)) && styles.menuRowBorder,
                      pressed && styles.menuRowPressed,
                    ]}
                  >
                    <Ionicons name={entry.icon} size={20} color={profilePalette.inkSecondary} />
                    <Text style={styles.menuLabel}>{entry.label}</Text>
                    <Ionicons
                      name={isAccount && accountExpanded ? 'chevron-down' : 'chevron-forward'}
                      size={18}
                      color={profilePalette.chevron}
                    />
                  </Pressable>

                  {isAccount && accountExpanded ? (
                    <View
                      testID="profile-account-details"
                      style={[styles.detailsBox, !isLast && styles.menuRowBorder]}
                    >
                      <DetailRow label="Họ và tên" value={user.displayName} selectable />
                      <DetailRow
                        label="MSSV / Tên đăng nhập"
                        value={user.identifier}
                        selectable
                      />
                      <DetailRow
                        label="Vai trò"
                        value={user.roles.map((role) => ROLE_LABELS[role]).join(', ')}
                      />
                      <DetailRow label="Mã tài khoản" value={user.id} selectable isLast />

                      <View style={styles.syncFooter}>
                        <Text
                          style={[
                            styles.syncFooterText,
                            isFromCache && styles.syncFooterWarning,
                          ]}
                        >
                          {syncing
                            ? 'Đang đồng bộ từ máy chủ...'
                            : isFromCache
                              ? 'Đang hiển thị dữ liệu tạm'
                              : 'Đã đồng bộ từ máy chủ'}
                        </Text>
                        <Pressable
                          testID="profile-refresh-inline-button"
                          accessibilityRole="button"
                          onPress={onRefresh}
                          style={({ pressed }) => pressed && styles.pressed}
                        >
                          <Text style={styles.syncFooterLink}>Làm mới</Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>

          <View style={styles.logoutWrap}>
            <Pressable
              testID="logout-button"
              accessibilityRole="button"
              disabled={isLoggingOut}
              onPress={onLogout}
              style={({ pressed }) => [
                styles.logoutButton,
                pressed && !isLoggingOut && styles.pressed,
                isLoggingOut && styles.disabled,
              ]}
            >
              {isLoggingOut ? (
                <ActivityIndicator color={profilePalette.logoutText} size="small" />
              ) : (
                <Text style={styles.logoutButtonText}>Đăng xuất</Text>
              )}
            </Pressable>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: profilePalette.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
    backgroundColor: profilePalette.surface,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: profilePalette.ink,
  },
  editButton: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.72,
  },
  disabled: {
    opacity: 0.6,
  },
  scroll: {
    flex: 1,
    backgroundColor: profilePalette.canvas,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: spacing.xl,
  },
  heroSection: {
    alignItems: 'center',
    backgroundColor: profilePalette.surface,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: profilePalette.border,
  },
  displayName: {
    marginTop: spacing.md,
    fontSize: typography.title,
    fontWeight: '700',
    color: profilePalette.ink,
    textAlign: 'center',
  },
  subtitle: {
    marginTop: spacing.xs,
    fontSize: typography.body - 1,
    color: profilePalette.inkSecondary,
    textAlign: 'center',
  },
  syncInline: {
    marginTop: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  syncInlineText: {
    fontSize: typography.caption,
    color: profilePalette.primary,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: spacing.md,
    marginHorizontal: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: profilePalette.warningBg,
    borderWidth: 1,
    borderColor: profilePalette.warningBorder,
    gap: spacing.sm,
  },
  bannerIcon: {
    marginTop: 1,
  },
  bannerTextWrap: {
    flex: 1,
    gap: spacing.xs,
  },
  warningText: {
    fontSize: typography.body - 1,
    color: profilePalette.warningText,
    lineHeight: 20,
  },
  retryLink: {
    alignSelf: 'flex-start',
    paddingVertical: 2,
  },
  retryLinkText: {
    fontSize: typography.body - 1,
    fontWeight: '700',
    color: profilePalette.warningText,
    textDecorationLine: 'underline',
  },
  menuCard: {
    marginTop: spacing.md,
    backgroundColor: profilePalette.surface,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: profilePalette.border,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md + 3,
    gap: spacing.md,
    backgroundColor: profilePalette.surface,
  },
  menuRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: profilePalette.border,
  },
  menuRowPressed: {
    backgroundColor: profilePalette.surfaceTint,
  },
  menuLabel: {
    flex: 1,
    fontSize: typography.body,
    color: profilePalette.ink,
    fontWeight: '500',
  },
  detailsBox: {
    backgroundColor: '#F7FBFA',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    gap: spacing.md,
  },
  detailRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: profilePalette.border,
  },
  detailLabel: {
    fontSize: typography.caption + 1,
    color: profilePalette.inkMuted,
  },
  detailValue: {
    flexShrink: 1,
    fontSize: typography.body - 1,
    color: profilePalette.ink,
    fontWeight: '600',
    textAlign: 'right',
  },
  syncFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  syncFooterText: {
    fontSize: typography.caption,
    color: profilePalette.inkMuted,
  },
  syncFooterWarning: {
    color: profilePalette.warningText,
  },
  syncFooterLink: {
    fontSize: typography.caption + 1,
    fontWeight: '600',
    color: profilePalette.primary,
  },
  logoutWrap: {
    marginTop: 'auto',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
  },
  logoutButton: {
    minHeight: 46,
    borderRadius: radius.md,
    backgroundColor: profilePalette.logoutBg,
    borderWidth: 1,
    borderColor: profilePalette.logoutBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  logoutButtonText: {
    fontSize: typography.body,
    fontWeight: '600',
    color: profilePalette.logoutText,
  },
  centeredBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    backgroundColor: profilePalette.canvas,
  },
  errorCircle: {
    width: 60,
    height: 60,
    borderRadius: radius.pill,
    backgroundColor: profilePalette.errorBg,
    borderWidth: 1,
    borderColor: profilePalette.errorBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  stateTitle: {
    marginTop: spacing.md,
    fontSize: typography.heading,
    fontWeight: '700',
    color: profilePalette.ink,
    textAlign: 'center',
  },
  stateSubtitle: {
    marginTop: spacing.xs,
    fontSize: typography.body - 1,
    color: profilePalette.inkSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  stateActions: {
    marginTop: spacing.xl,
    width: '100%',
    gap: spacing.md,
  },
  retryButton: {
    minHeight: 46,
    borderRadius: radius.md,
    backgroundColor: profilePalette.surface,
    borderWidth: 1,
    borderColor: profilePalette.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  retryButtonText: {
    fontSize: typography.body,
    fontWeight: '600',
    color: profilePalette.ink,
  },
});