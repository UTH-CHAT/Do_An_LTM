import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components';
import { radius, spacing, typography } from '@/theme';
import type { ConversationSummary } from '@/types/contracts';

import { chatPalette } from './chatTheme';
import type { DirectoryUser } from './CreateGroupScreen';

const PREVIEW_MEMBER_LIMIT = 3;

const groupPalette = {
  divider: '#E5EEEC',
  inputBg: '#F0F5F4',
  chevron: '#94A3A8',
  dangerBg: '#FEF2F2',
  dangerBorder: '#FECACA',
  dangerText: '#DC2626',
  warningBg: '#FEF3C7',
  warningBorder: '#FDE68A',
  warningText: '#92400E',
} as const;

export interface GroupMemberItem {
  id: string;
  identifier: string;
  displayName: string;
  lastReadSeq?: string;
}

export interface GroupDetailsScreenProps {
  conversation: ConversationSummary;
  members: GroupMemberItem[];
  currentUserId?: string;
  loading?: boolean;
  refreshing?: boolean;
  error?: string | null;
  isLeaving?: boolean;
  onBack: () => void;
  onRefresh: () => void;
  onLeaveGroup: () => void;
  addModalVisible: boolean;
  onOpenAddModal: () => void;
  onCloseAddModal: () => void;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  searchResults: DirectoryUser[];
  isSearchingUsers: boolean;
  searchError?: string | null;
  onRetrySearch: () => void;
  isAddingMembers: boolean;
  addError?: string | null;
  onConfirmAddMembers: (memberIds: string[]) => void;
}

/**
 * Màn hình thông tin nhóm (W3-AND-12), bám bố cục `04 - THÔNG TIN NHÓM`
 * và luồng chọn thành viên của `02 - TẠO NHÓM MỚI`.
 */
export function GroupDetailsScreen({
  conversation,
  members,
  currentUserId,
  loading = false,
  refreshing = false,
  error = null,
  isLeaving = false,
  onBack,
  onRefresh,
  onLeaveGroup,
  addModalVisible,
  onOpenAddModal,
  onCloseAddModal,
  searchQuery,
  onSearchQueryChange,
  searchResults,
  isSearchingUsers,
  searchError = null,
  onRetrySearch,
  isAddingMembers,
  addError = null,
  onConfirmAddMembers,
}: GroupDetailsScreenProps) {
  const [selectedUsers, setSelectedUsers] = useState<DirectoryUser[]>([]);
  const [allMembersModalVisible, setAllMembersModalVisible] = useState(false);

  useEffect(() => {
    if (!addModalVisible) {
      setSelectedUsers([]);
    }
  }, [addModalVisible]);

  const previewMembers = useMemo(
    () => members.slice(0, PREVIEW_MEMBER_LIMIT),
    [members],
  );

  const existingMemberIds = useMemo(() => {
    const ids = new Set(members.map((m) => m.id));
    if (currentUserId) ids.add(currentUserId);
    return ids;
  }, [members, currentUserId]);

  const selectedIdSet = useMemo(
    () => new Set(selectedUsers.map((u) => u.id)),
    [selectedUsers],
  );

  const selectableUsers = useMemo(
    () => searchResults.filter((u) => !existingMemberIds.has(u.id)),
    [searchResults, existingMemberIds],
  );

  function toggleUser(user: DirectoryUser) {
    setSelectedUsers((prev) =>
      prev.some((item) => item.id === user.id)
        ? prev.filter((item) => item.id !== user.id)
        : [...prev, user],
    );
  }

  function removeSelectedUser(userId: string) {
    setSelectedUsers((prev) => prev.filter((item) => item.id !== userId));
  }

  function handleCloseAddModal() {
    if (isAddingMembers) return;
    setSelectedUsers([]);
    onCloseAddModal();
  }

  function handleSubmitAdd() {
    if (selectedUsers.length === 0 || isAddingMembers) return;
    onConfirmAddMembers(selectedUsers.map((u) => u.id));
  }

  function renderMemberRow(item: GroupMemberItem, isLast: boolean) {
    const isSelf = currentUserId !== undefined && item.id === currentUserId;
    return (
      <View
        key={item.id}
        testID={`group-member-${item.id}`}
        style={[styles.memberRow, isLast && styles.noBottomBorder]}
      >
        <Avatar name={item.displayName || item.identifier} size={40} />
        <View style={styles.memberInfo}>
          <View style={styles.memberNameRow}>
            <Text style={styles.memberName} numberOfLines={1}>
              {item.displayName || item.identifier}
            </Text>
            {isSelf ? (
              <View style={styles.selfBadge}>
                <Text style={styles.selfBadgeText}>Bạn</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.memberSub} numberOfLines={1}>
            {item.identifier}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'right', 'bottom', 'left']}>
      <View style={styles.header}>
        <Pressable
          testID="group-details-back"
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          disabled={isLeaving}
          onPress={onBack}
          style={({ pressed }) => [styles.headerIconBtn, pressed && styles.pressed]}
        >
          <Ionicons name="chevron-back" size={24} color={chatPalette.ink} />
        </Pressable>

        <Text style={styles.headerTitle} numberOfLines={1}>
          Thông tin nhóm
        </Text>

        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[chatPalette.primary]}
            tintColor={chatPalette.primary}
          />
        }
      >
        {/* Phần đầu nằm ngang giống 04 - THÔNG TIN NHÓM */}
        <View style={styles.heroSection}>
          <Avatar name={conversation.name} size={62} />
          <View style={styles.heroInfo}>
            <Text
              testID="group-details-name"
              style={styles.groupName}
              numberOfLines={2}
              selectable
            >
              {conversation.name}
            </Text>
            <Text testID="group-details-count" style={styles.groupMeta}>
              {`Nhóm · ${members.length} thành viên`}
            </Text>
          </View>
        </View>

        {error ? (
          <View testID="group-details-error" style={styles.warningBanner}>
            <Ionicons
              name="warning-outline"
              size={18}
              color={groupPalette.warningText}
              style={styles.bannerIcon}
            />
            <Text style={styles.warningText}>{error}</Text>
          </View>
        ) : null}

        {/* Danh sách tác vụ phẳng có mũi tên phải */}
        <View style={styles.menuSection}>
          <Pressable
            testID="add-member-button"
            accessibilityRole="button"
            disabled={isLeaving}
            onPress={onOpenAddModal}
            style={({ pressed }) => [
              styles.menuRow,
              pressed && !isLeaving && styles.rowPressed,
              isLeaving && styles.disabled,
            ]}
          >
            <Ionicons name="person-add-outline" size={20} color={chatPalette.ink} />
            <Text style={styles.menuLabel}>Thêm thành viên</Text>
            <Ionicons name="chevron-forward" size={18} color={groupPalette.chevron} />
          </Pressable>

          <Pressable
            testID="view-all-members-button"
            accessibilityRole="button"
            disabled={isLeaving}
            onPress={() => setAllMembersModalVisible(true)}
            style={({ pressed }) => [
              styles.menuRow,
              styles.noBottomBorder,
              pressed && !isLeaving && styles.rowPressed,
              isLeaving && styles.disabled,
            ]}
          >
            <Ionicons name="people-outline" size={20} color={chatPalette.ink} />
            <Text style={styles.menuLabel}>{`Thành viên (${members.length})`}</Text>
            <Ionicons name="chevron-forward" size={18} color={groupPalette.chevron} />
          </Pressable>
        </View>

        {/* Thành viên tiêu biểu (tối đa 3 người) */}
        <View style={styles.previewSection}>
          <Text style={styles.sectionTitle}>Thành viên tiêu biểu</Text>

          {loading && members.length === 0 ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator size="small" color={chatPalette.primary} />
              <Text style={styles.mutedText}>Đang tải danh sách thành viên...</Text>
            </View>
          ) : previewMembers.length === 0 ? (
            <View style={styles.emptyMembers}>
              <Text style={styles.mutedText}>Chưa có dữ liệu thành viên.</Text>
            </View>
          ) : (
            <>
              {previewMembers.map((member, index) =>
                renderMemberRow(member, index === previewMembers.length - 1),
              )}
              <Pressable
                testID="see-all-members-link"
                accessibilityRole="button"
                disabled={isLeaving}
                onPress={() => setAllMembersModalVisible(true)}
                style={({ pressed }) => [
                  styles.seeAllRow,
                  pressed && !isLeaving && styles.rowPressed,
                ]}
              >
                <Text style={styles.seeAllText}>
                  {`Xem tất cả thành viên (${members.length})`}
                </Text>
                <Ionicons name="chevron-forward" size={16} color={chatPalette.primary} />
              </Pressable>
            </>
          )}
        </View>

        <View style={styles.footer}>
          <Pressable
            testID="leave-group-button"
            accessibilityRole="button"
            disabled={isLeaving}
            onPress={onLeaveGroup}
            style={({ pressed }) => [
              styles.leaveButton,
              pressed && !isLeaving && styles.pressed,
              isLeaving && styles.disabled,
            ]}
          >
            {isLeaving ? (
              <ActivityIndicator color={groupPalette.dangerText} size="small" />
            ) : (
              <>
                <Ionicons name="log-out-outline" size={19} color={groupPalette.dangerText} />
                <Text style={styles.leaveButtonText}>Rời nhóm</Text>
              </>
            )}
          </Pressable>
        </View>
      </ScrollView>

      {/* Modal xem toàn bộ thành viên */}
      <Modal
        visible={allMembersModalVisible}
        animationType="slide"
        onRequestClose={() => setAllMembersModalVisible(false)}
      >
        <SafeAreaView style={styles.modalSafe} edges={['top', 'right', 'bottom', 'left']}>
          <View style={styles.header}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng"
              onPress={() => setAllMembersModalVisible(false)}
              style={({ pressed }) => [styles.headerIconBtn, pressed && styles.pressed]}
            >
              <Ionicons name="chevron-back" size={24} color={chatPalette.ink} />
            </Pressable>

            <Text style={styles.headerTitle} numberOfLines={1}>
              {`Thành viên (${members.length})`}
            </Text>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng danh sách"
              onPress={() => setAllMembersModalVisible(false)}
              style={({ pressed }) => [styles.headerIconBtn, pressed && styles.pressed]}
            >
              <Ionicons name="close" size={22} color={chatPalette.inkSecondary} />
            </Pressable>
          </View>

          <FlatList
            data={members}
            keyExtractor={(item) => item.id}
            style={styles.searchList}
            renderItem={({ item, index }) =>
              renderMemberRow(item, index === members.length - 1)
            }
            ListEmptyComponent={
              !loading ? (
                <View style={styles.modalEmpty}>
                  <Text style={styles.mutedText}>Chưa có dữ liệu thành viên.</Text>
                </View>
              ) : undefined
            }
          />
        </SafeAreaView>
      </Modal>

      {/* Modal thêm thành viên (theo style 02 - TẠO NHÓM MỚI) */}
      <Modal
        visible={addModalVisible}
        animationType="slide"
        onRequestClose={handleCloseAddModal}
      >
        <SafeAreaView style={styles.modalSafe} edges={['top', 'right', 'bottom', 'left']}>
          <KeyboardAvoidingView
            style={styles.flex}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <View style={styles.header}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Đóng"
                disabled={isAddingMembers}
                onPress={handleCloseAddModal}
                style={({ pressed }) => [styles.headerIconBtn, pressed && styles.pressed]}
              >
                <Ionicons name="chevron-back" size={24} color={chatPalette.ink} />
              </Pressable>

              <Text style={styles.headerTitle} numberOfLines={1}>
                Thêm thành viên
              </Text>

              <Pressable
                accessibilityRole="button"
                disabled={isAddingMembers}
                onPress={handleCloseAddModal}
                style={({ pressed }) => [styles.headerIconBtn, pressed && styles.pressed]}
              >
                <Ionicons name="close" size={22} color={chatPalette.inkSecondary} />
              </Pressable>
            </View>

            <View style={styles.modalSearchWrap}>
              <View style={styles.searchBar}>
                <Ionicons name="search-outline" size={18} color={chatPalette.inkMuted} />
                <TextInput
                  testID="add-member-search-input"
                  value={searchQuery}
                  onChangeText={onSearchQueryChange}
                  placeholder="Tìm kiếm tên hoặc MSSV để thêm..."
                  placeholderTextColor={chatPalette.inkMuted}
                  style={styles.searchInput}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoFocus
                />
                {searchQuery.length > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Xóa từ khóa"
                    onPress={() => onSearchQueryChange('')}
                  >
                    <Ionicons name="close-circle" size={18} color={chatPalette.inkMuted} />
                  </Pressable>
                ) : null}
              </View>
            </View>

            {selectedUsers.length > 0 ? (
              <View style={styles.selectedSection}>
                <Text style={styles.selectedLabel}>
                  {`Thành viên đã chọn (${String(selectedUsers.length).padStart(2, '0')})`}
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipsRow}
                >
                  {selectedUsers.map((u) => (
                    <View key={u.id} style={styles.chip}>
                      <Avatar name={u.displayName || u.identifier} size={22} />
                      <Text style={styles.chipText} numberOfLines={1}>
                        {u.displayName || u.identifier}
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Bỏ chọn ${u.displayName}`}
                        onPress={() => removeSelectedUser(u.id)}
                        hitSlop={6}
                      >
                        <Ionicons name="close" size={14} color={chatPalette.inkSecondary} />
                      </Pressable>
                    </View>
                  ))}
                </ScrollView>
              </View>
            ) : null}

            {addError ? (
              <View style={[styles.warningBanner, styles.modalBanner]}>
                <Ionicons name="warning-outline" size={18} color={groupPalette.dangerText} />
                <Text style={styles.dangerBannerText}>{addError}</Text>
              </View>
            ) : null}

            {searchError ? (
              <View style={[styles.warningBanner, styles.modalBanner]}>
                <Ionicons name="warning-outline" size={18} color={groupPalette.warningText} />
                <View style={styles.bannerBody}>
                  <Text style={styles.warningText}>{searchError}</Text>
                  <Pressable onPress={onRetrySearch}>
                    <Text style={styles.retryLink}>Thử lại</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            <View style={styles.modalListHeader}>
              <Text style={styles.modalSectionLabel}>Kết quả tìm kiếm</Text>
            </View>

            {isSearchingUsers ? (
              <View style={styles.modalLoading}>
                <ActivityIndicator size="small" color={chatPalette.primary} />
                <Text style={styles.mutedText}>Đang tìm kiếm...</Text>
              </View>
            ) : (
              <FlatList
                data={selectableUsers}
                keyExtractor={(item) => item.id}
                keyboardShouldPersistTaps="handled"
                style={styles.searchList}
                ListEmptyComponent={
                  <View style={styles.modalEmpty}>
                    <Text style={styles.mutedText}>
                      {searchQuery.trim().length < 2
                        ? 'Nhập ít nhất 2 ký tự để tìm người dùng.'
                        : 'Không tìm thấy người dùng phù hợp hoặc đã ở trong nhóm.'}
                    </Text>
                  </View>
                }
                renderItem={({ item }) => {
                  const checked = selectedIdSet.has(item.id);
                  return (
                    <Pressable
                      testID={`add-candidate-${item.id}`}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked }}
                      onPress={() => toggleUser(item)}
                      style={({ pressed }) => [
                        styles.candidateRow,
                        checked && styles.candidateRowActive,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name={checked ? 'checkbox' : 'square-outline'}
                        size={22}
                        color={checked ? chatPalette.primary : groupPalette.chevron}
                      />
                      <Avatar name={item.displayName || item.identifier} size={40} />
                      <View style={styles.memberInfo}>
                        <Text style={styles.memberName} numberOfLines={1}>
                          {item.displayName || item.identifier}
                        </Text>
                        <Text style={styles.memberSub} numberOfLines={1}>
                          {item.identifier}
                        </Text>
                      </View>
                    </Pressable>
                  );
                }}
              />
            )}

            <View style={styles.modalFooter}>
              <Pressable
                testID="confirm-add-members-button"
                accessibilityRole="button"
                disabled={selectedUsers.length === 0 || isAddingMembers}
                onPress={handleSubmitAdd}
                style={({ pressed }) => [
                  styles.submitButton,
                  (selectedUsers.length === 0 || isAddingMembers) && styles.submitButtonDisabled,
                  pressed && selectedUsers.length > 0 && !isAddingMembers && styles.pressed,
                ]}
              >
                {isAddingMembers ? (
                  <ActivityIndicator color={chatPalette.textInverse} size="small" />
                ) : (
                  <Text style={styles.submitButtonText}>
                    {selectedUsers.length > 0
                      ? `Thêm thành viên (${selectedUsers.length})`
                      : 'Chọn thành viên để thêm'}
                  </Text>
                )}
              </Pressable>
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    backgroundColor: chatPalette.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 2,
    backgroundColor: chatPalette.surface,
    borderBottomWidth: 1,
    borderBottomColor: groupPalette.divider,
  },
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: typography.heading + 1,
    fontWeight: '700',
    color: chatPalette.ink,
  },
  headerSpacer: {
    width: 40,
  },
  pressed: {
    opacity: 0.72,
  },
  rowPressed: {
    backgroundColor: groupPalette.inputBg,
  },
  disabled: {
    opacity: 0.55,
  },
  scroll: {
    flex: 1,
    backgroundColor: chatPalette.canvas,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: spacing.xl,
  },
  heroSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: chatPalette.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: groupPalette.divider,
  },
  heroInfo: {
    flex: 1,
    gap: 3,
  },
  groupName: {
    fontSize: typography.heading + 2,
    fontWeight: '700',
    color: chatPalette.ink,
  },
  groupMeta: {
    fontSize: typography.body - 1,
    color: chatPalette.inkSecondary,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginTop: spacing.md,
    marginHorizontal: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: groupPalette.warningBg,
    borderWidth: 1,
    borderColor: groupPalette.warningBorder,
  },
  modalBanner: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
  },
  bannerIcon: {
    marginTop: 1,
  },
  bannerBody: {
    flex: 1,
    gap: spacing.xs,
  },
  warningText: {
    flex: 1,
    fontSize: typography.body - 1,
    color: groupPalette.warningText,
    lineHeight: 20,
  },
  dangerBannerText: {
    flex: 1,
    fontSize: typography.body - 1,
    color: groupPalette.dangerText,
    lineHeight: 20,
  },
  retryLink: {
    fontSize: typography.body - 1,
    fontWeight: '700',
    color: groupPalette.warningText,
    textDecorationLine: 'underline',
  },
  menuSection: {
    marginTop: spacing.sm,
    backgroundColor: chatPalette.surface,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: groupPalette.divider,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md + 2,
    borderBottomWidth: 1,
    borderBottomColor: groupPalette.divider,
  },
  menuLabel: {
    flex: 1,
    fontSize: typography.body,
    fontWeight: '500',
    color: chatPalette.ink,
  },
  previewSection: {
    marginTop: spacing.sm,
    backgroundColor: chatPalette.surface,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: groupPalette.divider,
    paddingTop: spacing.md,
  },
  sectionTitle: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xs,
    fontSize: typography.body,
    fontWeight: '700',
    color: chatPalette.ink,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: chatPalette.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 4,
    borderBottomWidth: 1,
    borderBottomColor: groupPalette.divider,
  },
  noBottomBorder: {
    borderBottomWidth: 0,
  },
  memberInfo: {
    flex: 1,
  },
  memberNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  memberName: {
    flexShrink: 1,
    fontSize: typography.body,
    fontWeight: '600',
    color: chatPalette.ink,
  },
  selfBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 1,
    borderRadius: radius.pill,
    backgroundColor: chatPalette.groupBg,
    borderWidth: 1,
    borderColor: chatPalette.groupBorder,
  },
  selfBadgeText: {
    fontSize: typography.caption - 1,
    fontWeight: '600',
    color: chatPalette.groupText,
  },
  memberSub: {
    fontSize: typography.caption + 1,
    color: chatPalette.inkMuted,
    marginTop: 2,
  },
  seeAllRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: groupPalette.divider,
  },
  seeAllText: {
    fontSize: typography.body - 1,
    fontWeight: '600',
    color: chatPalette.primary,
  },
  emptyMembers: {
    padding: spacing.lg,
    alignItems: 'center',
  },
  mutedText: {
    fontSize: typography.body - 1,
    color: chatPalette.inkMuted,
    textAlign: 'center',
  },
  footer: {
    marginTop: 'auto',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
  },
  leaveButton: {
    minHeight: 46,
    borderRadius: radius.md,
    backgroundColor: groupPalette.dangerBg,
    borderWidth: 1,
    borderColor: groupPalette.dangerBorder,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  leaveButtonText: {
    fontSize: typography.body,
    fontWeight: '600',
    color: groupPalette.dangerText,
  },
  modalSafe: {
    flex: 1,
    backgroundColor: chatPalette.surface,
  },
  modalSearchWrap: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: groupPalette.divider,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: groupPalette.inputBg,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    minHeight: 42,
  },
  searchInput: {
    flex: 1,
    fontSize: typography.body,
    color: chatPalette.ink,
    paddingVertical: spacing.xs + 2,
  },
  selectedSection: {
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: groupPalette.divider,
  },
  selectedLabel: {
    paddingHorizontal: spacing.lg,
    fontSize: typography.caption + 1,
    fontWeight: '700',
    color: chatPalette.ink,
    marginBottom: spacing.sm,
  },
  chipsRow: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    backgroundColor: chatPalette.surfaceTint,
    borderWidth: 1,
    borderColor: chatPalette.borderStrong,
    borderRadius: radius.pill,
    paddingLeft: 4,
    paddingRight: spacing.sm,
    paddingVertical: 4,
    maxWidth: 180,
  },
  chipText: {
    fontSize: typography.caption + 1,
    fontWeight: '600',
    color: chatPalette.ink,
    flexShrink: 1,
  },
  modalListHeader: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
  },
  modalSectionLabel: {
    fontSize: typography.caption + 1,
    fontWeight: '700',
    color: chatPalette.inkSecondary,
  },
  modalLoading: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  searchList: {
    flex: 1,
  },
  modalEmpty: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
    alignItems: 'center',
  },
  candidateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: groupPalette.divider,
    backgroundColor: chatPalette.surface,
  },
  candidateRowActive: {
    backgroundColor: chatPalette.surfaceTint,
  },
  modalFooter: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: groupPalette.divider,
    backgroundColor: chatPalette.surface,
  },
  submitButton: {
    minHeight: 48,
    borderRadius: radius.md + 2,
    backgroundColor: chatPalette.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  submitButtonDisabled: {
    backgroundColor: chatPalette.primaryDisabled,
  },
  submitButtonText: {
    fontSize: typography.body,
    fontWeight: '700',
    color: chatPalette.textInverse,
  },
});