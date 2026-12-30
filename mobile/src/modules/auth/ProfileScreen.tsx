import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppButton, Avatar } from '@/components';
import { radius, spacing, typography } from '@/theme';

import type { CurrentUser, UserRole } from './types';

// Đồng bộ tone Teal / Mint với module Chat mà không tạo phụ thuộc chéo từ auth sang chat.
const profilePalette = {
  primary: '#24615F',
  canvas: '#F3F8F7',
  surface: '#FFFFFF',
  surfaceTint: '#EBF3F2',
  border: '#DCE9E7',
  borderStrong: '#C5DCD9',
  ink: '#1C2A2B',
  inkSecondary: '#5B6E70',
  inkMuted: '#829395',
  roleBg: '#E3F2EF',
  roleBorder: '#BCD9D4',
  roleText: '#1E5654',
  warningBg: '#FEF3C7',
  warningBorder: '#FDE68A',
  warningText: '#92400E',
  errorBg: '#FEE2E2',
  errorBorder: '#FECACA',
  errorText: '#991B1B',
} as const;

const ROLE_LABELS: Record<UserRole, string> = {
  STUDENT: 'Sinh viên',
  LECTURER: 'Giảng viên',
  STAFF: 'Nhân viên',
  ADMIN: 'Quản trị viên',
  SYSTEM_ADMIN: 'Quản trị hệ thống',
};

type IoniconName = ComponentProps<typeof Ionicons>['name'];

export interface ProfileScreenProps {
  user: CurrentUser | null;
  loading?: boolean;
  syncing?: boolean;
  refreshing?: boolean;
  error?: string | null;
  isFromCache?: boolean;
  isLoggingOut?: boolean;
  onBack: () => void;
  onRefresh: () => void;
  onRetry: () => void;
  onLogout: () => void;
}

interface InfoRowProps {
  icon: IoniconName;
  label: string;
  value: string;
  selectable?: boolean;
  isLast?: boolean;
}

function InfoRow({ icon, label, value, selectable = false, isLast = false }: InfoRowProps) {
  return (
    <View style={[styles.infoRow, !isLast && styles.infoRowBorder]}>
      <View style={styles.infoIconWrap}>
        <Ionicons name={icon} size={18} color={profilePalette.primary} />
      </View>
      <View style={styles.infoContent}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue} selectable={selectable}>
          {value}
        </Text>
      </View>
    </View>
  );
}

/**
 * Màn hình thông tin cá nhân (W3-AND-04):
 * hiển thị tên, MSSV/tên đăng nhập, vai trò, mã tài khoản từ GET /api/v1/users/me và nút đăng xuất.
 */
export function ProfileScreen({
  user,
  loading = false,
  syncing = false,
  refreshing = false,
  error = null,
  isFromCache = false,
  isLoggingOut = false,
  onBack,
  onRefresh,
  onRetry,
  onLogout,
}: ProfileScreenProps) {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'right', 'bottom', 'left']}>
      <View style={styles.header}>
        <Pressable
          testID="profile-back-button"
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          disabled={isLoggingOut}
          onPress={onBack}
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
        >
          <Ionicons name="arrow-back" size={22} color={profilePalette.ink} />
        </Pressable>

        <Text style={styles.headerTitle}>Cá nhân</Text>
        <View style={styles.headerSpacer} />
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
            <Ionicons name="warning-outline" size={30} color={profilePalette.errorText} />
          </View>
          <Text style={styles.stateTitle}>Không tải được hồ sơ</Text>
          <Text style={styles.stateSubtitle}>
            {error ?? 'Không thể lấy thông tin tài khoản lúc này. Vui lòng thử lại.'}
          </Text>
          <View style={styles.stateActions}>
            <AppButton
              testID="profile-retry-button"
              title="Thử lại"
              variant="secondary"
              onPress={onRetry}
            />
            <AppButton
              testID="logout-button"
              title="Đăng xuất"
              variant="danger"
              loading={isLoggingOut}
              onPress={onLogout}
            />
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

          <View style={styles.heroCard}>
            <Avatar name={user.displayName} size={84} />
            <Text testID="profile-display-name" style={styles.displayName} selectable>
              {user.displayName}
            </Text>
            <Text testID="profile-identifier-subtitle" style={styles.identifierSubtitle} selectable>
              {user.identifier}
            </Text>

            <View testID="profile-roles" style={styles.rolesWrap}>
              {user.roles.map((role) => (
                <View key={role} style={styles.roleBadge}>
                  <Text style={styles.roleBadgeText}>{ROLE_LABELS[role]}</Text>
                </View>
              ))}
            </View>

            <View style={styles.syncStatusPill}>
              {syncing ? (
                <>
                  <ActivityIndicator size="small" color={profilePalette.primary} />
                  <Text style={styles.syncStatusText}>Đang đồng bộ từ máy chủ...</Text>
                </>
              ) : isFromCache ? (
                <>
                  <Ionicons
                    name="warning-outline"
                    size={14}
                    color={profilePalette.warningText}
                  />
                  <Text style={[styles.syncStatusText, styles.syncStatusWarning]}>
                    Đang hiển thị dữ liệu tạm
                  </Text>
                </>
              ) : (
                <>
                  <Ionicons
                    name="cloud-done-outline"
                    size={14}
                    color={profilePalette.primary}
                  />
                  <Text style={styles.syncStatusText}>Đã đồng bộ từ máy chủ</Text>
                </>
              )}
            </View>
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Thông tin tài khoản</Text>
            <InfoRow
              icon="person-outline"
              label="Họ và tên"
              value={user.displayName}
              selectable
            />
            <InfoRow
              icon="id-card-outline"
              label="MSSV / Tên đăng nhập"
              value={user.identifier}
              selectable
            />
            <InfoRow
              icon="shield-checkmark-outline"
              label="Vai trò"
              value={user.roles.map((role) => ROLE_LABELS[role]).join(', ')}
            />
            <InfoRow
              icon="key-outline"
              label="Mã tài khoản"
              value={user.id}
              selectable
              isLast
            />
          </View>

          <View style={styles.footer}>
            <AppButton
              testID="logout-button"
              title="Đăng xuất"
              variant="danger"
              loading={isLoggingOut}
              onPress={onLogout}
            />
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: profilePalette.canvas,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: profilePalette.surface,
    borderBottomWidth: 1,
    borderBottomColor: profilePalette.border,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: profilePalette.surfaceTint,
  },
  headerTitle: {
    fontSize: typography.title - 2,
    fontWeight: '700',
    color: profilePalette.ink,
  },
  headerSpacer: {
    width: 40,
    height: 40,
  },
  pressed: {
    opacity: 0.72,
  },
  centeredBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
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
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.lg,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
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
  heroCard: {
    alignItems: 'center',
    backgroundColor: profilePalette.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: profilePalette.border,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  displayName: {
    marginTop: spacing.md,
    fontSize: typography.title,
    fontWeight: '700',
    color: profilePalette.ink,
    textAlign: 'center',
  },
  identifierSubtitle: {
    marginTop: spacing.xs,
    fontSize: typography.body,
    color: profilePalette.inkSecondary,
    textAlign: 'center',
  },
  rolesWrap: {
    marginTop: spacing.md,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  roleBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 1,
    borderRadius: radius.pill,
    backgroundColor: profilePalette.roleBg,
    borderWidth: 1,
    borderColor: profilePalette.roleBorder,
  },
  roleBadgeText: {
    fontSize: typography.caption + 1,
    fontWeight: '600',
    color: profilePalette.roleText,
  },
  syncStatusPill: {
    marginTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: profilePalette.surfaceTint,
  },
  syncStatusText: {
    fontSize: typography.caption,
    color: profilePalette.primary,
    fontWeight: '500',
  },
  syncStatusWarning: {
    color: profilePalette.warningText,
  },
  sectionCard: {
    backgroundColor: profilePalette.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: profilePalette.border,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xs,
  },
  sectionTitle: {
    fontSize: typography.heading - 1,
    fontWeight: '700',
    color: profilePalette.ink,
    marginBottom: spacing.sm,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  infoRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: profilePalette.border,
  },
  infoIconWrap: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: profilePalette.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoContent: {
    flex: 1,
  },
  infoLabel: {
    fontSize: typography.caption,
    color: profilePalette.inkMuted,
    marginBottom: 2,
  },
  infoValue: {
    fontSize: typography.body,
    color: profilePalette.ink,
    fontWeight: '600',
  },
  footer: {
    marginTop: spacing.xs,
  },
});