import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  type ApiConversationItem,
  type ApiDirectoryUser,
  createOrGetDirectConversation,
  searchUsers,
} from './chatApi';
import { chatPalette } from './chatTheme';

export interface NewDirectChatScreenProps {
  getBearerToken: () => string;
  onBack: () => void;
  onOpenConversation: (conversation: ApiConversationItem) => void;
}

const SEARCH_DEBOUNCE_MS = 350;

export function NewDirectChatScreen({
  getBearerToken,
  onBack,
  onOpenConversation,
}: NewDirectChatScreenProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ApiDirectoryUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [openingUserId, setOpeningUserId] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);

  const trimmedQuery = query.trim();

  useEffect(() => {
    if (trimmedQuery.length < 2) {
      setResults([]);
      setSearchError(null);
      setSearching(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const bearerToken = getBearerToken();
        const users = await searchUsers(trimmedQuery, { bearerToken });
        if (!cancelled) {
          setResults(users);
        }
      } catch (err) {
        if (!cancelled) {
          const message =
            err instanceof Error ? err.message : 'Không thể tìm kiếm người dùng.';
          setSearchError(message);
          setResults([]);
        }
      } finally {
        if (!cancelled) {
          setSearching(false);
        }
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trimmedQuery, getBearerToken]);

  async function handleSelectUser(user: ApiDirectoryUser) {
    if (openingUserId) return;
    setOpeningUserId(user.id);
    setOpenError(null);
    try {
      const bearerToken = getBearerToken();
      const conversation = await createOrGetDirectConversation(user.id, bearerToken);
      onOpenConversation(conversation);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Không thể mở phòng chat 1-1.';
      setOpenError(message);
    } finally {
      setOpeningUserId(null);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <Pressable onPress={onBack} hitSlop={8} style={styles.backButton}>
            <Text style={styles.backText}>← Quay lại</Text>
          </Pressable>
          <Text style={styles.title}>Tin nhắn mới</Text>
          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.searchBox}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Nhập tên hoặc MSSV (tối thiểu 2 ký tự)..."
            placeholderTextColor={chatPalette.inkMuted}
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
            clearButtonMode="while-editing"
            style={styles.searchInput}
          />
        </View>

        {openError ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{openError}</Text>
          </View>
        ) : null}

        {trimmedQuery.length < 2 ? (
          <View style={styles.centerBox}>
            <Text style={styles.hintText}>
              Nhập ít nhất 2 ký tự (tên hoặc mã số sinh viên) để tìm người dùng.
            </Text>
          </View>
        ) : searching ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="small" color={chatPalette.primary} />
            <Text style={styles.hintText}>Đang tìm kiếm...</Text>
          </View>
        ) : searchError ? (
          <View style={styles.centerBox}>
            <Text style={styles.errorText}>{searchError}</Text>
          </View>
        ) : results.length === 0 ? (
          <View style={styles.centerBox}>
            <Text style={styles.hintText}>Không tìm thấy người dùng phù hợp.</Text>
          </View>
        ) : (
          <FlatList
            data={results}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.listContent}
            renderItem={({ item }) => {
              const isOpening = openingUserId === item.id;
              const label = item.displayName.trim() || item.identifier;
              return (
                <Pressable
                  style={({ pressed }) => [
                    styles.userRow,
                    pressed && styles.userRowPressed,
                    openingUserId && !isOpening && styles.userRowDisabled,
                  ]}
                  disabled={Boolean(openingUserId)}
                  onPress={() => handleSelectUser(item)}
                >
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                      {label.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <View style={styles.userInfo}>
                    <Text style={styles.userName} numberOfLines={1}>
                      {label}
                    </Text>
                    <Text style={styles.userIdentifier} numberOfLines={1}>
                      {item.identifier}
                    </Text>
                  </View>
                  {isOpening ? (
                    <ActivityIndicator size="small" color={chatPalette.primary} />
                  ) : (
                    <View style={styles.directBadge}>
                      <Text style={styles.openText}>Nhắn tin</Text>
                    </View>
                  )}
                </Pressable>
              );
            }}
          />
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: chatPalette.surface,
  },
  container: {
    flex: 1,
    backgroundColor: chatPalette.canvas,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    backgroundColor: chatPalette.surface,
    borderBottomWidth: 1,
    borderBottomColor: chatPalette.border,
  },
  backButton: {
    minWidth: 72,
  },
  backText: {
    fontSize: 16,
    fontWeight: '500',
    color: chatPalette.primary,
  },
  title: {
    fontSize: 17,
    fontWeight: '600',
    color: chatPalette.ink,
  },
  headerSpacer: {
    minWidth: 72,
  },
  searchBox: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: chatPalette.surface,
    borderBottomWidth: 1,
    borderBottomColor: chatPalette.border,
  },
  searchInput: {
    backgroundColor: chatPalette.surfaceTint,
    borderWidth: 1,
    borderColor: chatPalette.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: chatPalette.ink,
  },
  errorBanner: {
    marginHorizontal: 16,
    marginTop: 10,
    padding: 10,
    borderRadius: 8,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 14,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 8,
  },
  hintText: {
    fontSize: 14,
    color: chatPalette.inkSecondary,
    textAlign: 'center',
  },
  listContent: {
    paddingVertical: 8,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: chatPalette.surface,
    borderBottomWidth: 1,
    borderBottomColor: chatPalette.border,
  },
  userRowPressed: {
    backgroundColor: chatPalette.surfaceTint,
  },
  userRowDisabled: {
    opacity: 0.5,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: chatPalette.avatarSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: {
    fontSize: 16,
    fontWeight: '600',
    color: chatPalette.primaryDeep,
  },
  userInfo: {
    flex: 1,
    marginRight: 8,
  },
  userName: {
    fontSize: 15,
    fontWeight: '600',
    color: chatPalette.ink,
  },
  userIdentifier: {
    fontSize: 13,
    color: chatPalette.inkSecondary,
    marginTop: 2,
  },
  directBadge: {
    backgroundColor: chatPalette.directBg,
    borderWidth: 1,
    borderColor: chatPalette.directBorder,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  openText: {
    fontSize: 13,
    fontWeight: '600',
    color: chatPalette.directText,
  },
});
