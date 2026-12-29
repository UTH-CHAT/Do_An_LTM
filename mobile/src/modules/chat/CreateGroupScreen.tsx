import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components';
import { radius, spacing, typography } from '@/theme';

import { chatPalette } from './chatTheme';
import type { ApiDirectoryUser } from './chatApi';

export type DirectoryUser = ApiDirectoryUser;

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function filterUsersLocally(
  users: DirectoryUser[],
  rawQuery: string,
  excludeUserId?: string,
): DirectoryUser[] {
  const candidates = excludeUserId ? users.filter((u) => u.id !== excludeUserId) : users;
  const keyword = normalizeSearchText(rawQuery);
  if (!keyword) return candidates;

  return candidates.filter((user) => {
    const nameMatch = normalizeSearchText(user.displayName).includes(keyword);
    const idMatch = normalizeSearchText(user.identifier).includes(keyword);
    const roleMatch = user.roleLabel
      ? normalizeSearchText(user.roleLabel).includes(keyword)
      : false;
    return nameMatch || idMatch || roleMatch;
  });
}

const GROUP_NAME_MAX = 100;

export interface CreateGroupPayload {
  name: string;
  memberIds: string[];
  members: DirectoryUser[];
}

export interface CreateGroupScreenProps {
  users: DirectoryUser[];
  currentUserId?: string;
  isLoadingUsers?: boolean;
  searchError?: string | null;
  isSubmitting?: boolean;
  submitError?: string | null;
  minSearchLength?: number;
  onSearchQueryChange?: (query: string) => void;
  onRetrySearch?: () => void;
  onBack: () => void;
  onCreateGroup: (payload: CreateGroupPayload) => void;
}

/**
 * Màn hình Tạo nhóm mới (W3-AND-11).
 * Tích hợp tìm kiếm người dùng (`GET /api/v1/users/search`) và tạo nhóm (`POST /api/v1/conversations/group`).
 */
export function CreateGroupScreen({
  users,
  currentUserId,
  isLoadingUsers = false,
  searchError = null,
  isSubmitting = false,
  submitError = null,
  minSearchLength = 0,
  onSearchQueryChange,
  onRetrySearch,
  onBack,
  onCreateGroup,
}: CreateGroupScreenProps) {
  const [groupName, setGroupName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUsers, setSelectedUsers] = useState<DirectoryUser[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);

  const selectedIdSet = useMemo(
    () => new Set(selectedUsers.map((user) => user.id)),
    [selectedUsers],
  );

  const trimmedQuery = searchQuery.trim();
  const isRemoteSearch = typeof onSearchQueryChange === 'function';
  const isQueryTooShort = minSearchLength > 0 && trimmedQuery.length < minSearchLength;

  const displayedUsers = useMemo(() => {
    if (isRemoteSearch) {
      if (isQueryTooShort) return [];
      return currentUserId ? users.filter((u) => u.id !== currentUserId) : users;
    }
    return filterUsersLocally(users, searchQuery, currentUserId);
  }, [isRemoteSearch, isQueryTooShort, users, searchQuery, currentUserId]);

  const trimmedName = groupName.trim();
  const canSubmit = !isSubmitting && trimmedName.length > 0 && selectedUsers.length >= 1;
  const activeError = validationError ?? submitError;

  function handleSearchChange(value: string) {
    setSearchQuery(value);
    onSearchQueryChange?.(value);
  }

  function toggleMember(member: DirectoryUser) {
    if (isSubmitting) return;
    setValidationError(null);
    setSelectedUsers((prev) =>
      prev.some((item) => item.id === member.id)
        ? prev.filter((item) => item.id !== member.id)
        : [...prev, member],
    );
  }

  function handlePickGroupAvatar() {
    Alert.alert(
      'Ảnh đại diện nhóm',
      'Tính năng tải ảnh nhóm sẽ được kết nối khi API tệp đính kèm hoàn tất.',
    );
  }

  function handleSubmit() {
    if (isSubmitting) return;
    if (!trimmedName) {
      setValidationError('Vui lòng đặt tên nhóm.');
      return;
    }
    if (selectedUsers.length === 0) {
      setValidationError('Vui lòng chọn ít nhất 1 thành viên để tạo nhóm.');
      return;
    }

    setValidationError(null);
    onCreateGroup({
      name: trimmedName,
      memberIds: selectedUsers.map((u) => u.id),
      members: selectedUsers,
    });
  }

  const formattedCount = String(selectedUsers.length).padStart(2, '0');

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'right', 'bottom', 'left']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <Pressable
            testID="create-group-back-button"
            accessibilityRole="button"
            accessibilityLabel="Quay lại"
            disabled={isSubmitting}
            onPress={onBack}
            style={({ pressed }) => [styles.backButton, pressed && styles.buttonPressed]}
          >
            <Ionicons name="chevron-back" size={22} color={chatPalette.ink} />
          </Pressable>

          <Text style={styles.headerTitle} numberOfLines={1}>
            Tạo nhóm mới
          </Text>

          <Pressable
            testID="create-group-header-submit"
            accessibilityRole="button"
            disabled={isSubmitting}
            onPress={handleSubmit}
            style={({ pressed }) => [styles.headerAction, pressed && styles.buttonPressed]}
          >
            <Text style={[styles.headerActionText, !canSubmit && styles.headerActionDisabled]}>
              {isSubmitting ? 'Đang tạo...' : 'Tiếp tục'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.body}>
          <View style={styles.nameSection}>
            <Pressable
              testID="create-group-avatar-picker"
              accessibilityRole="button"
              accessibilityLabel="Đặt ảnh nhóm"
              disabled={isSubmitting}
              onPress={handlePickGroupAvatar}
              style={({ pressed }) => [styles.avatarPicker, pressed && styles.buttonPressed]}
            >
              <Ionicons name="camera-outline" size={22} color={chatPalette.inkSecondary} />
              <Text style={styles.avatarPickerText}>Đặt ảnh{'\n'}nhóm</Text>
            </Pressable>

            <View style={styles.nameInputWrap}>
              <TextInput
                testID="create-group-name-input"
                accessibilityLabel="Tên nhóm"
                value={groupName}
                editable={!isSubmitting}
                onChangeText={(value) => {
                  setGroupName(value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="Đặt tên nhóm (bắt buộc)..."
                placeholderTextColor={chatPalette.inkMuted}
                maxLength={GROUP_NAME_MAX}
                style={styles.nameInput}
                returnKeyType="done"
              />
              <Text style={styles.nameCounter}>
                {groupName.length}/{GROUP_NAME_MAX}
              </Text>
            </View>
          </View>

          <View style={styles.searchBar}>
            <Ionicons name="search" size={18} color={chatPalette.inkSecondary} />
            <TextInput
              testID="create-group-search-input"
              accessibilityLabel="Tìm kiếm tên hoặc MSSV"
              value={searchQuery}
              editable={!isSubmitting}
              onChangeText={handleSearchChange}
              placeholder="Tìm kiếm tên hoặc MSSV để thêm..."
              placeholderTextColor={chatPalette.inkMuted}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.searchInput}
            />
            {isLoadingUsers ? (
              <ActivityIndicator size="small" color={chatPalette.primary} />
            ) : searchQuery.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Xóa tìm kiếm"
                onPress={() => handleSearchChange('')}
                hitSlop={8}
              >
                <Ionicons name="close-circle" size={18} color={chatPalette.inkMuted} />
              </Pressable>
            ) : null}
          </View>

          {activeError ? (
            <View testID="create-group-error-box" accessibilityRole="alert" style={styles.errorBox}>
              <Ionicons name="alert-circle-outline" size={16} color="#B91C1C" />
              <Text style={styles.errorText}>{activeError}</Text>
            </View>
          ) : null}

          {selectedUsers.length > 0 ? (
            <View style={styles.selectedSection}>
              <Text style={styles.sectionTitle}>Thành viên đã chọn ({formattedCount})</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {selectedUsers.map((member) => (
                  <View key={member.id} style={styles.chip}>
                    <Avatar name={member.displayName} size={24} />
                    <Text style={styles.chipLabel} numberOfLines={1}>
                      {member.displayName}
                    </Text>
                    <Pressable
                      testID={`create-group-remove-${member.id}`}
                      accessibilityRole="button"
                      accessibilityLabel={`Bỏ chọn ${member.displayName}`}
                      hitSlop={6}
                      disabled={isSubmitting}
                      onPress={() => toggleMember(member)}
                    >
                      <Ionicons name="close" size={15} color={chatPalette.inkSecondary} />
                    </Pressable>
                  </View>
                ))}
              </ScrollView>
            </View>
          ) : null}

          <Text style={styles.sectionTitle}>
            {isRemoteSearch ? 'Kết quả tìm kiếm' : 'Gợi ý / Danh bạ (A - Z)'}
          </Text>

          {searchError && !isLoadingUsers ? (
            <View style={styles.searchErrorBox}>
              <Text style={styles.searchErrorText}>{searchError}</Text>
              {onRetrySearch ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={onRetrySearch}
                  style={({ pressed }) => [styles.retryButton, pressed && styles.buttonPressed]}
                >
                  <Text style={styles.retryText}>Thử lại</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          <FlatList
            testID="create-group-directory-list"
            style={styles.list}
            data={displayedUsers}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={
              displayedUsers.length === 0 ? styles.emptyContainer : styles.listContent
            }
            ItemSeparatorComponent={() => <View style={styles.separator} />}
            renderItem={({ item }) => {
              const isSelected = selectedIdSet.has(item.id);
              const meta = item.roleLabel
                ? `${item.roleLabel} · ${item.identifier}`
                : item.identifier;
              return (
                <Pressable
                  testID={`create-group-member-${item.id}`}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isSelected, disabled: isSubmitting }}
                  disabled={isSubmitting}
                  onPress={() => toggleMember(item)}
                  style={({ pressed }) => [
                    styles.memberRow,
                    isSelected && styles.memberRowSelected,
                    pressed && styles.memberRowPressed,
                  ]}
                >
                  <View style={[styles.checkbox, isSelected && styles.checkboxChecked]}>
                    {isSelected ? (
                      <Ionicons name="checkmark" size={14} color={chatPalette.textInverse} />
                    ) : null}
                  </View>

                  <Avatar name={item.displayName} size={42} />

                  <View style={styles.memberInfo}>
                    <Text style={styles.memberName} numberOfLines={1}>
                      {item.displayName}
                    </Text>
                    <Text style={styles.memberMeta} numberOfLines={1}>
                      {meta}
                    </Text>
                  </View>
                </Pressable>
              );
            }}
            ListEmptyComponent={
              isLoadingUsers ? (
                <View style={styles.emptyBox}>
                  <ActivityIndicator size="small" color={chatPalette.primary} />
                  <Text style={styles.emptySubtitle}>Đang tìm người dùng...</Text>
                </View>
              ) : isQueryTooShort ? (
                <View style={styles.emptyBox}>
                  <Ionicons name="search-outline" size={36} color={chatPalette.inkMuted} />
                  <Text style={styles.emptyTitle}>Tìm thành viên nhóm</Text>
                  <Text style={styles.emptySubtitle}>
                    Nhập ít nhất {minSearchLength} ký tự (tên hoặc MSSV) để bắt đầu tìm kiếm.
                  </Text>
                </View>
              ) : searchError ? undefined : (
                <View style={styles.emptyBox}>
                  <Ionicons name="people-outline" size={36} color={chatPalette.inkMuted} />
                  <Text style={styles.emptyTitle}>Không tìm thấy người dùng</Text>
                  <Text style={styles.emptySubtitle}>
                    Thử tìm bằng tên hoặc MSSV khác.
                  </Text>
                </View>
              )
            }
          />
        </View>

        <View style={styles.footer}>
          <Pressable
            testID="create-group-submit-button"
            accessibilityRole="button"
            disabled={!canSubmit}
            onPress={handleSubmit}
            style={({ pressed }) => [
              styles.submitButton,
              !canSubmit && styles.submitButtonDisabled,
              pressed && canSubmit && styles.submitButtonPressed,
            ]}
          >
            {isSubmitting ? (
              <View style={styles.submitLoadingRow}>
                <ActivityIndicator size="small" color={chatPalette.textInverse} />
                <Text style={styles.submitText}>Đang tạo nhóm...</Text>
              </View>
            ) : (
              <Text style={styles.submitText}>
                {selectedUsers.length > 0
                  ? `Tạo nhóm (${selectedUsers.length} thành viên)`
                  : 'Tạo nhóm'}
              </Text>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: chatPalette.surface,
  },
  flex: {
    flex: 1,
    backgroundColor: chatPalette.canvas,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: chatPalette.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: 1,
    borderBottomColor: chatPalette.border,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: chatPalette.surfaceTint,
  },
  buttonPressed: {
    opacity: 0.72,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '700',
    color: chatPalette.ink,
    marginHorizontal: spacing.sm,
  },
  headerAction: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  headerActionText: {
    fontSize: typography.body,
    fontWeight: '700',
    color: chatPalette.primary,
  },
  headerActionDisabled: {
    color: chatPalette.inkMuted,
  },
  body: {
    flex: 1,
    minHeight: 0,
    backgroundColor: chatPalette.surface,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    gap: spacing.md,
  },
  nameSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatarPicker: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: chatPalette.borderStrong,
    backgroundColor: chatPalette.canvas,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  avatarPickerText: {
    fontSize: 10,
    fontWeight: '600',
    color: chatPalette.inkSecondary,
    textAlign: 'center',
    lineHeight: 12,
  },
  nameInputWrap: {
    flex: 1,
    gap: 4,
  },
  nameInput: {
    borderWidth: 1,
    borderColor: chatPalette.borderStrong,
    borderRadius: radius.md,
    backgroundColor: chatPalette.canvas,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: typography.body,
    color: chatPalette.ink,
  },
  nameCounter: {
    fontSize: 11,
    color: chatPalette.inkMuted,
    textAlign: 'right',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: chatPalette.surfaceTint,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 44,
  },
  searchInput: {
    flex: 1,
    height: '100%',
    fontSize: typography.body - 1,
    color: chatPalette.ink,
    paddingVertical: 0,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  errorText: {
    flex: 1,
    fontSize: typography.caption + 1,
    color: '#B91C1C',
  },
  searchErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  searchErrorText: {
    flex: 1,
    fontSize: typography.caption + 1,
    color: '#B91C1C',
  },
  retryButton: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: chatPalette.surface,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  retryText: {
    fontSize: typography.caption,
    fontWeight: '700',
    color: '#B91C1C',
  },
  selectedSection: {
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: chatPalette.ink,
  },
  chipRow: {
    gap: spacing.sm,
    paddingBottom: 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: chatPalette.surfaceTint,
    borderWidth: 1,
    borderColor: chatPalette.borderStrong,
    borderRadius: radius.pill,
    paddingVertical: 4,
    paddingLeft: 4,
    paddingRight: 10,
    maxWidth: 180,
  },
  chipLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: chatPalette.ink,
    flexShrink: 1,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingBottom: spacing.md,
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.xl,
  },
  separator: {
    height: 1,
    backgroundColor: chatPalette.border,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.sm,
  },
  memberRowSelected: {
    backgroundColor: '#F3FAF8',
  },
  memberRowPressed: {
    opacity: 0.78,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: chatPalette.borderStrong,
    backgroundColor: chatPalette.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: chatPalette.primary,
    borderColor: chatPalette.primary,
  },
  memberInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  memberName: {
    fontSize: typography.body,
    fontWeight: '600',
    color: chatPalette.ink,
  },
  memberMeta: {
    fontSize: typography.caption,
    color: chatPalette.inkSecondary,
  },
  emptyBox: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
  },
  emptyTitle: {
    fontSize: typography.body,
    fontWeight: '700',
    color: chatPalette.ink,
    marginTop: spacing.xs,
  },
  emptySubtitle: {
    fontSize: typography.caption + 1,
    color: chatPalette.inkSecondary,
    textAlign: 'center',
  },
  footer: {
    backgroundColor: chatPalette.surface,
    borderTopWidth: 1,
    borderTopColor: chatPalette.border,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  submitButton: {
    backgroundColor: chatPalette.primaryDeep,
    borderRadius: radius.md,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitButtonDisabled: {
    backgroundColor: chatPalette.primaryDisabled,
  },
  submitButtonPressed: {
    opacity: 0.88,
  },
  submitLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  submitText: {
    color: chatPalette.textInverse,
    fontSize: typography.body,
    fontWeight: '700',
  },
});
