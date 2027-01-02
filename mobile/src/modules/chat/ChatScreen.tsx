import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Sharing from 'expo-sharing';
import { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  type LayoutChangeEvent,
  Linking,
  Modal,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppButton, AppInput, Avatar, ConnectionBanner, MessageBubble } from '@/components';
import { ImageViewerModal } from '@/components/ImageViewerModal';
import { getAccessToken, refreshAccessToken } from '@/modules/auth';
import type { RealtimeStatus } from '@/services/realtime/websocket';
import { radius, spacing, typography } from '@/theme';
import type { ChatMessageItem, ConversationSummary } from '@/types/contracts';

import {
  encodeAttachmentMessageText,
  formatByteSize,
  parseAttachmentMessageText,
} from './attachmentMessage';
import { MissedCallRow } from './MissedCallRow';
import {
  buildChatTimelineItems,
  type ChatTimelineItem,
  type MissedCallItem,
} from './missedCall';
import {
  getAttachmentDownloadUrl,
  isUploadCancelledError,
  uploadConversationAttachment,
  type UploadFileCandidate,
} from './attachmentUpload';
import { ChatImageBubble } from './ChatImageBubble';
import { UTH_ROBOT_LOGO, chatPalette } from './chatTheme';
import { openRemoteDocument, pickDocumentFile, type PickedDocument } from './fileAttachment';
import { captureImageFromCamera, pickImageFromLibrary } from './imagePicker';
import type { RoomHistoryState } from './messageHistoryManager';
import { formatMessageTime, getConversationSubtitle } from './messageTimeline';
import type { MessageSendError } from './RealtimeChatContext';

const EMPTY_MISSED_CALLS: MissedCallItem[] = [];

export interface ChatScreenProps {
  conversation: ConversationSummary;
  messages: ChatMessageItem[];
  missedCalls?: MissedCallItem[];
  onSendMessage: (text: string) => string | null | void;
  /** Nháp hiện tại của phòng (giữ nguyên chữ đã gõ). */
  draft: string;
  onDraftChange: (text: string) => void;
  onBack: () => void;
  onOpenGroupDetails?: () => void;
  memberCount?: number;
  realtimeStatus?: RealtimeStatus;
  realtimeError?: string | null;
  isOffline?: boolean;
  history?: RoomHistoryState;
  onLoadOlder?: () => void;
  onRetryHistory?: () => void;
  messageErrors?: Record<string, MessageSendError>;
  onRetryMessage?: (messageId: string) => void;
  onReconnect?: () => void;
}

const LOAD_OLDER_THRESHOLD_PX = 80;
const SCROLL_BOTTOM_BUTTON_THRESHOLD_PX = 120;
const MAX_DOC_BYTES = 50 * 1024 * 1024;

function getDateKey(value?: string | number | Date): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

function formatDateSeparatorLabel(value?: string | number | Date): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const todayKey = getDateKey(now);

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = getDateKey(yesterday);

  const itemKey = getDateKey(date);
  if (itemKey === todayKey) return 'Hôm nay';
  if (itemKey === yesterdayKey) return 'Hôm qua';

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()}`;
}

interface ImageUploadState {
  asset: UploadFileCandidate;
  percent: number;
  status: 'uploading' | 'error';
  errorMessage?: string;
}

/**
 * Màn hình chat (`W2-IOS-03` / `W3-IOS-02` / `W3-IOS-08` / `W3-IOS-12` / `W3-IOS-13`).
 * Hỗ trợ gửi nhận realtime STOMP 1.2, tải lịch sử phân trang khi kéo lên,
 * chia tin theo ngày, nhấn giữ để sao chép, nút cuộn về tin mới nhất,
 * gửi ảnh từ thư viện / máy ảnh kèm thanh tiến trình tải lên
 * và chọn/xem thử tệp đính kèm PDF, DOCX, XLSX (tối đa 50 MB).
 */
export function ChatScreen({
  conversation,
  messages,
  missedCalls = EMPTY_MISSED_CALLS,
  onSendMessage,
  draft,
  onDraftChange,
  onBack,
  onOpenGroupDetails,
  memberCount,
  realtimeStatus,
  realtimeError,
  isOffline = false,
  history,
  onLoadOlder,
  onRetryHistory,
  messageErrors,
  onRetryMessage,
  onReconnect,
}: ChatScreenProps) {
  const [composerError, setComposerError] = useState<string | null>(null);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState<string | null>(null);
  const [pickerSheetVisible, setPickerSheetVisible] = useState(false);
  const [viewerImageUri, setViewerImageUri] = useState<string | null>(null);
  const [imageUpload, setImageUpload] = useState<ImageUploadState | null>(null);
  const [selectedDoc, setSelectedDoc] = useState<PickedDocument | null>(null);
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);

  const timelineItems = useMemo(
    () => buildChatTimelineItems(messages, missedCalls),
    [messages, missedCalls],
  );
  const listRef = useRef<FlatList<ChatTimelineItem>>(null);
  const listHeightRef = useRef(0);
  const contentHeightRef = useRef(0);
  const shouldStickToBottomRef = useRef(true);
  const forceBottomOnNextResizeRef = useRef(true);
  const prevScrollYRef = useRef(0);
  const prevMessageCountRef = useRef(timelineItems.length);
  const prevFirstMessageIdRef = useRef<string | undefined>(timelineItems[0]?.key);
  const prevLastMessageIdRef = useRef<string | undefined>(
    timelineItems[timelineItems.length - 1]?.key,
  );
  const hasInitialScrollDoneRef = useRef(false);
  const olderTriggerLockedRef = useRef(false);
  const scrollFrameRef = useRef<number | null>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const draftRef = useRef(draft);

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  const isRealtimeDisconnected =
    isOffline || (realtimeStatus !== undefined && realtimeStatus !== 'ready');
  const isUploadingImage = imageUpload?.status === 'uploading';
  const canSend =
    (draft.trim().length > 0 || selectedDoc !== null) &&
    !isRealtimeDisconnected &&
    !isUploadingDoc;
  const canPickImage = !isRealtimeDisconnected && !isUploadingImage;

  const handlePickDocument = useCallback(async () => {
    try {
      const doc = await pickDocumentFile();
      if (!doc) return;

      if (doc.size && doc.size > MAX_DOC_BYTES) {
        setComposerError('Chỉ hỗ trợ tài liệu PDF, DOCX, XLSX tối đa 50 MB.');
        return;
      }

      setComposerError(null);
      setSelectedDoc(doc);
    } catch (err) {
      Alert.alert(
        'Không thể chọn tệp',
        err instanceof Error ? err.message : 'Vui lòng thử lại.',
      );
    }
  }, []);

  const handlePreviewSelectedDoc = useCallback(async () => {
    if (!selectedDoc) return;
    try {
      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        Alert.alert('Không hỗ trợ', 'Thiết bị không hỗ trợ mở/chia sẻ tệp.');
        return;
      }
      await Sharing.shareAsync(selectedDoc.uri, {
        mimeType: selectedDoc.mimeType,
        dialogTitle: selectedDoc.name,
      });
    } catch (err) {
      Alert.alert(
        'Không thể mở tệp',
        err instanceof Error ? err.message : 'Vui lòng thử lại.',
      );
    }
  }, [selectedDoc]);

  const handleOpenReceivedDoc = useCallback(
    async (attachment: { id: string; fileName: string; contentType: string }) => {
      try {
        await openRemoteDocument(
          getAttachmentDownloadUrl(attachment.id),
          attachment.fileName,
          attachment.contentType,
          getAccessToken() ?? undefined,
        );
      } catch (err) {
        Alert.alert(
          'Không thể mở tệp',
          err instanceof Error ? err.message : 'Vui lòng thử lại.',
        );
      }
    },
    [],
  );

  const scrollToBottom = useCallback((animated: boolean) => {
    const list = listRef.current;
    if (!list) return;

    const contentHeight = contentHeightRef.current;
    const listHeight = listHeightRef.current;

    if (contentHeight > 0 && listHeight > 0) {
      const targetOffset = Math.max(0, contentHeight - listHeight);
      list.scrollToOffset({ offset: targetOffset, animated });
      return;
    }

    list.scrollToEnd({ animated });
  }, []);

  const scheduleScrollToBottom = useCallback(() => {
    scrollToBottom(false);

    if (scrollFrameRef.current !== null) {
      cancelAnimationFrame(scrollFrameRef.current);
    }

    scrollFrameRef.current = requestAnimationFrame(() => {
      scrollFrameRef.current = null;
      if (shouldStickToBottomRef.current || forceBottomOnNextResizeRef.current) {
        scrollToBottom(false);
      }
      hasInitialScrollDoneRef.current = true;
    });
  }, [scrollToBottom]);

  const handleCopyMessage = useCallback(async (text: string) => {
    if (!text.trim()) return;
    await Clipboard.setStringAsync(text);
    setCopiedNotice('Đã sao chép tin nhắn');

    if (copiedTimerRef.current) {
      clearTimeout(copiedTimerRef.current);
    }
    copiedTimerRef.current = setTimeout(() => {
      setCopiedNotice(null);
      copiedTimerRef.current = null;
    }, 1800);
  }, []);

  const handleScrollToLatestPress = useCallback(() => {
    shouldStickToBottomRef.current = true;
    forceBottomOnNextResizeRef.current = false;
    setShowScrollToBottom(false);
    scrollToBottom(true);
  }, [scrollToBottom]);

  const cancelImageUpload = useCallback(() => {
    if (uploadAbortRef.current) {
      uploadAbortRef.current.abort();
      uploadAbortRef.current = null;
    }
    setImageUpload(null);
  }, []);

  const startImageUpload = useCallback(
    async (asset: UploadFileCandidate) => {
      if (isRealtimeDisconnected) {
        setComposerError('Chưa kết nối được tới máy chủ. Không thể gửi ảnh.');
        return;
      }

      if (uploadAbortRef.current) {
        uploadAbortRef.current.abort();
      }
      const controller = new AbortController();
      uploadAbortRef.current = controller;

      setComposerError(null);
      setImageUpload({
        asset,
        percent: 0,
        status: 'uploading',
      });

      try {
        const metadata = await uploadConversationAttachment(conversation.id, asset, {
          getAccessToken,
          refreshAccessToken,
          expectedKind: 'image',
          signal: controller.signal,
          onProgress: ({ percent }) => {
            if (controller.signal.aborted) return;
            setImageUpload((prev) =>
              prev && prev.asset.uri === asset.uri && prev.status === 'uploading'
                ? { ...prev, percent }
                : prev,
            );
          },
        });

        if (controller.signal.aborted) return;

        const caption = draftRef.current.trim();
        const encoded = encodeAttachmentMessageText(
          {
            kind: 'image',
            id: metadata.id,
            fileName: metadata.fileName,
            contentType: metadata.contentType,
            size: metadata.size,
          },
          caption,
        );

        shouldStickToBottomRef.current = true;
        forceBottomOnNextResizeRef.current = true;
        setShowScrollToBottom(false);

        const sendError = onSendMessage(encoded);
        if (typeof sendError === 'string' && sendError.length > 0) {
          setComposerError(sendError);
          setImageUpload({
            asset,
            percent: 100,
            status: 'error',
            errorMessage: sendError,
          });
          return;
        }

        setImageUpload(null);
        if (caption) {
          onDraftChange('');
        }
      } catch (error) {
        if (isUploadCancelledError(error) || controller.signal.aborted) {
          setImageUpload(null);
          return;
        }
        const message =
          error instanceof Error
            ? error.message
            : 'Không thể tải ảnh lên. Vui lòng thử lại.';
        setImageUpload({
          asset,
          percent: 0,
          status: 'error',
          errorMessage: message,
        });
      } finally {
        if (uploadAbortRef.current === controller) {
          uploadAbortRef.current = null;
        }
      }
    },
    [conversation.id, isRealtimeDisconnected, onSendMessage],
  );

  const handleSelectImageSource = useCallback(
    async (source: 'library' | 'camera') => {
      setPickerSheetVisible(false);

      const result =
        source === 'library'
          ? await pickImageFromLibrary()
          : await captureImageFromCamera();

      if (result.status === 'canceled') {
        return;
      }

      if (result.status === 'permission-denied') {
        setComposerError(result.message);
        Alert.alert('Cần cấp quyền truy cập', result.message, [
          { text: 'Đóng', style: 'cancel' },
          {
            text: 'Mở Cài đặt',
            onPress: () => {
              void Linking.openSettings();
            },
          },
        ]);
        return;
      }

      if (result.status === 'error') {
        setComposerError(result.message);
        return;
      }

      void startImageUpload(result.asset);
    },
    [startImageUpload],
  );

  useEffect(() => {
    return () => {
      if (scrollFrameRef.current !== null) {
        cancelAnimationFrame(scrollFrameRef.current);
      }
      if (copiedTimerRef.current) {
        clearTimeout(copiedTimerRef.current);
      }
      if (uploadAbortRef.current) {
        uploadAbortRef.current.abort();
        uploadAbortRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!history?.loadingOlder) {
      olderTriggerLockedRef.current = false;
    }
  }, [history?.loadingOlder]);

  useEffect(() => {
    if (history?.loaded && timelineItems.length === 0) {
      hasInitialScrollDoneRef.current = true;
    }
  }, [history?.loaded, timelineItems.length]);

  useEffect(() => {
    shouldStickToBottomRef.current = true;
    forceBottomOnNextResizeRef.current = true;
    hasInitialScrollDoneRef.current = false;
    olderTriggerLockedRef.current = false;
    prevScrollYRef.current = 0;
    prevMessageCountRef.current = 0;
    prevFirstMessageIdRef.current = undefined;
    prevLastMessageIdRef.current = undefined;
    if (uploadAbortRef.current) {
      uploadAbortRef.current.abort();
      uploadAbortRef.current = null;
    }
    setImageUpload(null);
    setSelectedDoc(null);
    setPickerSheetVisible(false);
    setViewerImageUri(null);
    setShowScrollToBottom(false);
    scheduleScrollToBottom();
  }, [conversation.id, scheduleScrollToBottom]);

  useEffect(() => {
    const nextCount = timelineItems.length;
    const nextFirstId = timelineItems[0]?.key;
    const nextLastId = timelineItems[nextCount - 1]?.key;

    const prevCount = prevMessageCountRef.current;
    const prevFirstId = prevFirstMessageIdRef.current;
    const prevLastId = prevLastMessageIdRef.current;

    const isInitialPopulate = prevCount === 0 && nextCount > 0;
    const isPrependedOlder =
      prevCount > 0 && nextFirstId !== prevFirstId && nextLastId === prevLastId;
    const isAppendedTail = nextCount > 0 && nextLastId !== prevLastId;

    if (isPrependedOlder) {
      // Giữ nguyên vị trí đang đọc khi chèn thêm tin cũ ở đầu danh sách.
      forceBottomOnNextResizeRef.current = false;
      shouldStickToBottomRef.current = false;
    } else if (isInitialPopulate) {
      shouldStickToBottomRef.current = true;
      forceBottomOnNextResizeRef.current = true;
      setShowScrollToBottom(false);
      scheduleScrollToBottom();
    } else if (isAppendedTail) {
      const lastEntry = timelineItems[nextCount - 1];
      const isOwnLastMessage =
        lastEntry?.kind === 'message' && lastEntry.message.isOwn;
      if (shouldStickToBottomRef.current || isOwnLastMessage) {
        shouldStickToBottomRef.current = true;
        forceBottomOnNextResizeRef.current = true;
        setShowScrollToBottom(false);
        scheduleScrollToBottom();
      }
    }

    prevMessageCountRef.current = nextCount;
    prevFirstMessageIdRef.current = nextFirstId;
    prevLastMessageIdRef.current = nextLastId;
  }, [timelineItems, scheduleScrollToBottom]);

  async function handleSend() {
    const text = draft.trim();
    if (!text && !selectedDoc) return;
    if (isRealtimeDisconnected) {
      setComposerError('Chưa kết nối được tới máy chủ. Tin nhắn chưa được gửi.');
      return;
    }

    if (selectedDoc) {
      if (isUploadingDoc) return;
      setComposerError(null);
      setIsUploadingDoc(true);

      try {
        const metadata = await uploadConversationAttachment(
          conversation.id,
          {
            uri: selectedDoc.uri,
            fileName: selectedDoc.name,
            mimeType: selectedDoc.mimeType,
            size: selectedDoc.size,
          },
          {
            getAccessToken,
            refreshAccessToken,
            expectedKind: 'document',
          },
        );

        const encoded = encodeAttachmentMessageText(
          {
            kind: 'file',
            id: metadata.id,
            fileName: metadata.fileName,
            contentType: metadata.contentType,
            size: metadata.size,
          },
          text,
        );

        shouldStickToBottomRef.current = true;
        forceBottomOnNextResizeRef.current = true;
        setShowScrollToBottom(false);

        const sendError = onSendMessage(encoded);
        if (typeof sendError === 'string' && sendError.length > 0) {
          setComposerError(sendError);
          return;
        }

        onDraftChange('');
        setSelectedDoc(null);
      } catch (error) {
        if (!isUploadCancelledError(error)) {
          setComposerError(
            error instanceof Error
              ? error.message
              : 'Không thể tải tệp lên. Vui lòng thử lại.',
          );
        }
      } finally {
        setIsUploadingDoc(false);
      }
      return;
    }

    shouldStickToBottomRef.current = true;
    forceBottomOnNextResizeRef.current = true;
    setShowScrollToBottom(false);
    const sendError = onSendMessage(text);
    if (typeof sendError === 'string' && sendError.length > 0) {
      setComposerError(sendError);
      return;
    }
    setComposerError(null);
    onDraftChange('');
  }

  function handleListLayout(event: LayoutChangeEvent) {
    const nextHeight = event.nativeEvent.layout.height;
    if (nextHeight <= 0) return;

    const prevHeight = listHeightRef.current;
    listHeightRef.current = nextHeight;

    if (
      (shouldStickToBottomRef.current || forceBottomOnNextResizeRef.current) &&
      nextHeight !== prevHeight
    ) {
      scheduleScrollToBottom();
    }
  }

  function handleContentSizeChange(_width: number, height: number) {
    contentHeightRef.current = height;

    if (shouldStickToBottomRef.current || forceBottomOnNextResizeRef.current) {
      shouldStickToBottomRef.current = true;
      forceBottomOnNextResizeRef.current = false;
      scheduleScrollToBottom();
    }
  }

  function handleScrollBeginDrag() {
    forceBottomOnNextResizeRef.current = false;
  }

  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;

    if (layoutMeasurement.height > 0) {
      listHeightRef.current = layoutMeasurement.height;
    }
    if (contentSize.height > 0) {
      contentHeightRef.current = contentSize.height;
    }

    const scrollingUp = contentOffset.y < prevScrollYRef.current - 2;
    if (scrollingUp) {
      forceBottomOnNextResizeRef.current = false;
    }
    prevScrollYRef.current = contentOffset.y;

    const maxOffset = Math.max(0, contentSize.height - layoutMeasurement.height);
    const distanceFromBottom = maxOffset - contentOffset.y;

    if (!forceBottomOnNextResizeRef.current) {
      shouldStickToBottomRef.current = distanceFromBottom <= 48;
      setShowScrollToBottom(distanceFromBottom > SCROLL_BOTTOM_BUTTON_THRESHOLD_PX);
    }

    if (
      hasInitialScrollDoneRef.current &&
      !forceBottomOnNextResizeRef.current &&
      scrollingUp &&
      contentOffset.y <= LOAD_OLDER_THRESHOLD_PX &&
      history?.hasOlder &&
      !history.loadingOlder &&
      !history.error &&
      !olderTriggerLockedRef.current &&
      onLoadOlder
    ) {
      olderTriggerLockedRef.current = true;
      onLoadOlder();
    }
  }

  function renderHeaderComponent() {
    if (history?.loadingOlder) {
      return (
        <View testID="chat-loading-older" style={styles.historyHeaderRow}>
          <ActivityIndicator size="small" color={chatPalette.primary} />
          <Text style={styles.historyHeaderText}>Đang tải tin cũ hơn...</Text>
        </View>
      );
    }

    if (history?.hasOlder && !history.error && onLoadOlder) {
      return (
        <View style={styles.historyHeaderRow}>
          <Pressable
            testID="chat-load-older-button"
            accessibilityRole="button"
            onPress={() => {
              olderTriggerLockedRef.current = true;
              onLoadOlder();
            }}
            style={({ pressed }) => [styles.loadOlderButton, pressed && styles.backPressed]}
          >
            <Ionicons name="arrow-up-circle-outline" size={16} color={chatPalette.primary} />
            <Text style={styles.loadOlderText}>Tải thêm tin nhắn cũ</Text>
          </Pressable>
        </View>
      );
    }

    if (history?.loaded && messages.length > 0 && !history.hasOlder) {
      return (
        <View style={styles.historyHeaderRow}>
          <Text style={styles.historyHeaderText}>Đã hiển thị toàn bộ lịch sử tin nhắn</Text>
        </View>
      );
    }

    return undefined;
  }

  function renderEmptyComponent() {
    if (history?.loading && !history.loaded) {
      return (
        <View testID="chat-history-loading" style={styles.emptyBox}>
          <ActivityIndicator size="large" color={chatPalette.primary} />
          <Text style={styles.emptyText}>Đang tải lịch sử tin nhắn...</Text>
        </View>
      );
    }

    if (history?.error && !history.loaded) {
      return (
        <View testID="chat-history-error" style={styles.emptyBox}>
          <Image source={UTH_ROBOT_LOGO} style={styles.emptyLogo} resizeMode="contain" />
          <Text style={styles.emptyText}>{history.error}</Text>
          {onRetryHistory ? (
            <View style={styles.emptyRetryWrap}>
              <AppButton title="Thử lại" variant="secondary" onPress={onRetryHistory} />
            </View>
          ) : null}
        </View>
      );
    }

    return (
      <View style={styles.emptyBox}>
        <Image source={UTH_ROBOT_LOGO} style={styles.emptyLogo} resizeMode="contain" />
        <Text style={styles.emptyText}>Chưa có tin nhắn trong phòng {conversation.id}.</Text>
      </View>
    );
  }

  const groupSubtitle =
    memberCount && memberCount > 0
      ? `${getConversationSubtitle(conversation)} · ${memberCount} thành viên`
      : getConversationSubtitle(conversation);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'right', 'bottom', 'left']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'web' ? undefined : 'padding'}
        keyboardVerticalOffset={0}
      >
        <View style={styles.header}>
          <Pressable
            testID="chat-back-button"
            accessibilityRole="button"
            accessibilityLabel="Quay lại danh sách hội thoại"
            onPress={onBack}
            style={({ pressed }) => [styles.backButton, pressed && styles.backPressed]}
          >
            <Ionicons name="chevron-back" size={22} color={chatPalette.ink} />
          </Pressable>

          <Avatar name={conversation.name} size={42} isOnline={!conversation.isGroup} />

          <View style={styles.headerMeta}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {conversation.name}
            </Text>
            <View style={styles.statusRow}>
              {!conversation.isGroup ? <View style={styles.onlineDot} /> : null}
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {conversation.isGroup ? groupSubtitle : `Phòng ${conversation.id} · Đang hoạt động`}
              </Text>
            </View>
          </View>

          {conversation.isGroup && onOpenGroupDetails ? (
            <Pressable
              testID="open-group-details-button"
              accessibilityRole="button"
              accessibilityLabel="Chi tiết nhóm"
              onPress={onOpenGroupDetails}
              style={{ padding: 6 }}
            >
              <Ionicons name="information-circle-outline" size={22} color={chatPalette.primary} />
            </Pressable>
          ) : null}
        </View>

        <ConnectionBanner
          testIDPrefix="chat"
          status={realtimeStatus}
          errorMessage={realtimeError}
          isOffline={isOffline}
          onReconnect={onReconnect}
        />

        {history?.error && realtimeStatus !== 'auth-required' ? (
          <View testID="chat-history-error-bar" style={styles.historyErrorBar}>
            <Text style={styles.historyErrorText} numberOfLines={2}>
              {history.error}
            </Text>
            {onRetryHistory ? (
              <Pressable
                accessibilityRole="button"
                onPress={onRetryHistory}
                style={({ pressed }) => [styles.reconnectBtn, pressed && styles.backPressed]}
              >
                <Text style={styles.reconnectText}>Thử lại</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <View style={styles.chatBody}>
          <View pointerEvents="none" style={styles.watermarkLayer}>
            <Image source={UTH_ROBOT_LOGO} style={styles.watermarkImage} resizeMode="contain" />
          </View>

          <FlatList
            ref={listRef}
            testID="chat-messages-list"
            style={styles.messageList}
            data={timelineItems}
            keyExtractor={(item) => item.key}
            keyboardShouldPersistTaps="handled"
            scrollEventThrottle={16}
            maintainVisibleContentPosition={
              Platform.OS !== 'web' ? { minIndexForVisible: 0 } : undefined
            }
            contentContainerStyle={
              timelineItems.length === 0 ? styles.emptyContainer : styles.messagesContent
            }
            onLayout={handleListLayout}
            onContentSizeChange={handleContentSizeChange}
            onScroll={handleScroll}
            onScrollBeginDrag={handleScrollBeginDrag}
            ListHeaderComponent={renderHeaderComponent()}
            ListFooterComponent={timelineItems.length > 0 ? <View style={styles.listFooter} /> : undefined}
            renderItem={({ item: entry, index }) => {
              const currentDateKey = getDateKey(entry.sentAt);
              const prevDateKey = index > 0 ? getDateKey(timelineItems[index - 1]?.sentAt) : '';
              const showDateSeparator =
                Boolean(currentDateKey) && (index === 0 || currentDateKey !== prevDateKey);
              const dateLabel = showDateSeparator ? formatDateSeparatorLabel(entry.sentAt) : '';

              if (entry.kind === 'missed_call') {
                return (
                  <View>
                    {showDateSeparator && dateLabel ? (
                      <View testID="chat-date-separator" style={styles.dateSeparator}>
                        <Text style={styles.dateSeparatorText}>{dateLabel}</Text>
                      </View>
                    ) : null}
                    <MissedCallRow item={entry.missedCall} />
                  </View>
                );
              }

              const item = entry.message;

              const parsedAttachment = parseAttachmentMessageText(item.text);
              const copyValue = parsedAttachment
                ? parsedAttachment.caption || parsedAttachment.attachment.fileName
                : item.text;

              const sendError =
                item.isOwn && item.status === 'ERROR'
                  ? messageErrors?.[item.messageId]
                  : undefined;
              const canRetry = Boolean(
                sendError?.retryable && onRetryMessage && realtimeStatus === 'ready',
              );

              return (
                <View>
                  {showDateSeparator && dateLabel ? (
                    <View testID="chat-date-separator" style={styles.dateSeparator}>
                      <Text style={styles.dateSeparatorText}>{dateLabel}</Text>
                    </View>
                  ) : null}

                  <Pressable
                    onLongPress={() => {
                      void handleCopyMessage(copyValue);
                    }}
                    delayLongPress={300}
                    style={({ pressed }) => [pressed && styles.bubblePressed]}
                  >
                    {parsedAttachment?.attachment.kind === 'image' ? (
                      <ChatImageBubble
                        attachment={parsedAttachment.attachment}
                        caption={parsedAttachment.caption}
                        isOwn={item.isOwn}
                        senderName={conversation.isGroup ? item.senderName : undefined}
                        sentAtLabel={formatMessageTime(item.sentAt)}
                        status={item.isOwn ? item.status : undefined}
                        onPressImage={(uri) => setViewerImageUri(uri)}
                      />
                    ) : parsedAttachment?.attachment.kind === 'file' ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Mở tệp ${parsedAttachment.attachment.fileName}`}
                        onPress={() => {
                          void handleOpenReceivedDoc(parsedAttachment.attachment);
                        }}
                      >
                        <MessageBubble
                          text={`📎 ${parsedAttachment.attachment.fileName} (${formatByteSize(parsedAttachment.attachment.size)})${parsedAttachment.caption ? `\n${parsedAttachment.caption}` : ''}`}
                          isOwn={item.isOwn}
                          senderName={conversation.isGroup ? item.senderName : undefined}
                          sentAtLabel={formatMessageTime(item.sentAt)}
                          status={item.isOwn ? item.status : undefined}
                        />
                      </Pressable>
                    ) : (
                      <MessageBubble
                        text={item.text}
                        isOwn={item.isOwn}
                        senderName={conversation.isGroup ? item.senderName : undefined}
                        sentAtLabel={formatMessageTime(item.sentAt)}
                        status={item.isOwn ? item.status : undefined}
                      />
                    )}
                  </Pressable>

                  {sendError ? (
                    <View style={styles.msgErrorRow}>
                      <Text style={styles.msgErrorText}>{sendError.reason}</Text>
                      {canRetry ? (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => onRetryMessage?.(item.messageId)}
                        >
                          <Text style={styles.retryLink}>Thử lại</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            }}
            ListEmptyComponent={renderEmptyComponent()}
          />

          {copiedNotice ? (
            <View testID="chat-copied-toast" pointerEvents="none" style={styles.copiedToast}>
              <Ionicons name="checkmark-circle" size={16} color={chatPalette.textInverse} />
              <Text style={styles.copiedToastText}>{copiedNotice}</Text>
            </View>
          ) : null}

          {showScrollToBottom && timelineItems.length > 0 ? (
            <Pressable
              testID="chat-scroll-to-bottom-button"
              accessibilityRole="button"
              accessibilityLabel="Cuộn về tin nhắn mới nhất"
              onPress={handleScrollToLatestPress}
              style={({ pressed }) => [
                styles.scrollBottomButton,
                pressed && styles.scrollBottomButtonPressed,
              ]}
            >
              <Ionicons name="chevron-down" size={20} color={chatPalette.textInverse} />
            </Pressable>
          ) : null}
        </View>

        {imageUpload ? (
          <View testID="chat-image-upload-bar" style={styles.uploadBar}>
            <Image
              source={{ uri: imageUpload.asset.uri }}
              style={styles.uploadThumb}
              resizeMode="cover"
            />
            <View style={styles.uploadBody}>
              <View style={styles.uploadTitleRow}>
                <Text style={styles.uploadFileName} numberOfLines={1}>
                  {imageUpload.asset.fileName}
                </Text>
                {imageUpload.asset.size !== undefined ? (
                  <Text style={styles.uploadSizeText}>
                    {formatByteSize(imageUpload.asset.size)}
                  </Text>
                ) : null}
              </View>

              {imageUpload.status === 'uploading' ? (
                <>
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        { width: `${Math.max(4, imageUpload.percent)}%` },
                      ]}
                    />
                  </View>
                  <Text testID="chat-image-upload-percent" style={styles.uploadStatusText}>
                    Đang tải ảnh lên... {imageUpload.percent}%
                  </Text>
                </>
              ) : (
                <View style={styles.uploadErrorRow}>
                  <Text style={styles.uploadErrorText} numberOfLines={2}>
                    {imageUpload.errorMessage ?? 'Tải ảnh thất bại.'}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      void startImageUpload(imageUpload.asset);
                    }}
                  >
                    <Text style={styles.retryLink}>Thử lại</Text>
                  </Pressable>
                </View>
              )}
            </View>
            <Pressable
              testID="chat-image-upload-cancel"
              accessibilityRole="button"
              accessibilityLabel="Hủy tải ảnh"
              onPress={cancelImageUpload}
              hitSlop={8}
              style={({ pressed }) => [pressed && styles.backPressed]}
            >
              <Ionicons name="close-circle" size={22} color={chatPalette.inkMuted} />
            </Pressable>
          </View>
        ) : null}

        {composerError ? (
          <View testID="chat-composer-error" style={styles.composerErrorBar}>
            <Text style={styles.composerErrorText}>{composerError}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng thông báo lỗi"
              onPress={() => setComposerError(null)}
              hitSlop={8}
            >
              <Ionicons name="close" size={16} color="#991B1B" />
            </Pressable>
          </View>
        ) : null}

        {selectedDoc ? (
          <View testID="chat-selected-doc" style={styles.selectedDocBar}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Xem thử tệp ${selectedDoc.name}`}
              onPress={() => {
                void handlePreviewSelectedDoc();
              }}
              style={styles.selectedDocInfo}
            >
              <Ionicons name="document-text-outline" size={18} color={chatPalette.primary} />
              <Text style={styles.selectedDocName} numberOfLines={1}>
                {selectedDoc.name}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Bỏ chọn tệp"
              onPress={() => setSelectedDoc(null)}
              hitSlop={8}
            >
              <Ionicons name="close-circle" size={18} color={chatPalette.inkMuted} />
            </Pressable>
          </View>
        ) : null}

        <View style={styles.composer}>
          <Pressable
            testID="chat-attach-button"
            accessibilityRole="button"
            accessibilityLabel="Đính kèm tệp PDF, DOCX, XLSX"
            onPress={() => {
              void handlePickDocument();
            }}
            style={({ pressed }) => [styles.attachButton, pressed && styles.backPressed]}
          >
            <Ionicons name="attach" size={22} color={chatPalette.inkSecondary} />
          </Pressable>
          <Pressable
            testID="chat-image-picker-button"
            accessibilityRole="button"
            accessibilityLabel="Gửi ảnh từ thư viện hoặc máy ảnh"
            disabled={!canPickImage}
            onPress={() => setPickerSheetVisible(true)}
            style={({ pressed }) => [
              styles.imagePickerButton,
              !canPickImage && styles.imagePickerButtonDisabled,
              pressed && canPickImage && styles.backPressed,
            ]}
          >
            <Ionicons
              name="image-outline"
              size={22}
              color={canPickImage ? chatPalette.primary : chatPalette.inkMuted}
            />
          </Pressable>
          <View style={styles.inputWrap}>
            <AppInput
              testID="chat-message-input"
              value={draft}
              onChangeText={(value) => {
                onDraftChange(value);
                if (composerError) setComposerError(null);
              }}
              placeholder="Nhập tin nhắn tiếng Việt hoặc emoji..."
              placeholderTextColor={chatPalette.inkMuted}
              returnKeyType="send"
              onSubmitEditing={handleSend}
              blurOnSubmit={false}
              style={styles.composerInput}
            />
          </View>
          <Pressable
            testID="chat-send-button"
            accessibilityRole="button"
            accessibilityLabel="Gửi tin nhắn"
            disabled={!canSend}
            onPress={handleSend}
            style={({ pressed }) => [
              styles.sendButton,
              !canSend && styles.sendButtonDisabled,
              pressed && canSend && styles.sendButtonPressed,
            ]}
          >
            <Ionicons
              name="send"
              size={18}
              color={chatPalette.textInverse}
              style={styles.sendIcon}
            />
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      <Modal
        visible={pickerSheetVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerSheetVisible(false)}
      >
        <Pressable
          style={styles.sheetBackdrop}
          onPress={() => setPickerSheetVisible(false)}
        >
          <Pressable style={styles.sheetCard} onPress={() => {}}>
            <Text style={styles.sheetTitle}>Gửi hình ảnh</Text>
            <Text style={styles.sheetSubtitle}>
              Hỗ trợ JPG, JPEG, PNG, WEBP, GIF · Tối đa 20 MB
            </Text>

            <Pressable
              testID="chat-pick-library-option"
              accessibilityRole="button"
              onPress={() => {
                void handleSelectImageSource('library');
              }}
              style={({ pressed }) => [styles.sheetOption, pressed && styles.sheetOptionPressed]}
            >
              <View style={styles.sheetOptionIcon}>
                <Ionicons name="images-outline" size={20} color={chatPalette.primary} />
              </View>
              <Text style={styles.sheetOptionText}>Chọn từ thư viện ảnh</Text>
            </Pressable>

            <Pressable
              testID="chat-pick-camera-option"
              accessibilityRole="button"
              onPress={() => {
                void handleSelectImageSource('camera');
              }}
              style={({ pressed }) => [styles.sheetOption, pressed && styles.sheetOptionPressed]}
            >
              <View style={styles.sheetOptionIcon}>
                <Ionicons name="camera-outline" size={20} color={chatPalette.primary} />
              </View>
              <Text style={styles.sheetOptionText}>Chụp ảnh bằng máy ảnh</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => setPickerSheetVisible(false)}
              style={({ pressed }) => [styles.sheetCancelBtn, pressed && styles.backPressed]}
            >
              <Text style={styles.sheetCancelText}>Hủy</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      <ImageViewerModal
        visible={viewerImageUri !== null}
        imageUri={viewerImageUri}
        onClose={() => setViewerImageUri(null)}
      />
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
    minHeight: 0,
    backgroundColor: chatPalette.canvas,
  },
  chatBody: {
    flex: 1,
    minHeight: 0,
    backgroundColor: chatPalette.canvas,
    position: 'relative',
  },
  watermarkLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  watermarkImage: {
    width: 184,
    height: 168,
    opacity: 0.09,
  },
  messageList: {
    flex: 1,
    minHeight: 0,
    backgroundColor: 'transparent',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flexShrink: 0,
    backgroundColor: chatPalette.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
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
  backPressed: {
    opacity: 0.72,
  },
  headerMeta: {
    flex: 1,
    minWidth: 0,
    paddingRight: 8,
  },
  headerTitle: {
    fontSize: typography.heading,
    fontWeight: '700',
    color: chatPalette.ink,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  onlineDot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: chatPalette.online,
  },
  headerSubtitle: {
    fontSize: typography.caption,
    color: chatPalette.inkSecondary,
    flexShrink: 1,
  },
  historyErrorBar: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    backgroundColor: '#FEF3C7',
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  historyErrorText: {
    flex: 1,
    fontSize: typography.caption,
    fontWeight: '500',
    color: '#92400E',
  },
  reconnectBtn: {
    backgroundColor: chatPalette.primary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  reconnectText: {
    fontSize: typography.caption,
    fontWeight: '600',
    color: chatPalette.textInverse,
  },
  historyHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    marginBottom: spacing.xs,
  },
  historyHeaderText: {
    fontSize: typography.caption,
    color: chatPalette.inkMuted,
  },
  loadOlderButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: chatPalette.surface,
    borderWidth: 1,
    borderColor: chatPalette.borderStrong,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  loadOlderText: {
    fontSize: typography.caption,
    fontWeight: '600',
    color: chatPalette.primary,
  },
  dateSeparator: {
    alignSelf: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.08)',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    marginVertical: spacing.sm,
  },
  dateSeparatorText: {
    fontSize: typography.caption,
    fontWeight: '600',
    color: chatPalette.inkSecondary,
  },
  bubblePressed: {
    opacity: 0.85,
  },
  copiedToast: {
    position: 'absolute',
    alignSelf: 'center',
    bottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  copiedToastText: {
    fontSize: typography.caption,
    fontWeight: '600',
    color: chatPalette.textInverse,
  },
  scrollBottomButton: {
    position: 'absolute',
    right: spacing.md,
    bottom: spacing.md,
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: chatPalette.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  scrollBottomButtonPressed: {
    backgroundColor: chatPalette.primaryDeep,
  },
  msgErrorRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: 4,
    marginBottom: 4,
  },
  msgErrorText: {
    fontSize: 11,
    color: '#B91C1C',
  },
  retryLink: {
    fontSize: 11,
    fontWeight: '700',
    color: chatPalette.primary,
    textDecorationLine: 'underline',
  },
  composerErrorBar: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    backgroundColor: '#FEE2E2',
    borderTopWidth: 1,
    borderTopColor: '#FECACA',
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  composerErrorText: {
    flex: 1,
    fontSize: typography.caption,
    color: '#991B1B',
  },
  selectedDocBar: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    backgroundColor: chatPalette.surfaceTint,
    borderTopWidth: 1,
    borderTopColor: chatPalette.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  selectedDocInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
  },
  selectedDocName: {
    flex: 1,
    fontSize: typography.caption,
    fontWeight: '600',
    color: chatPalette.ink,
  },
  attachButton: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: chatPalette.surfaceTint,
  },
  messagesContent: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  listFooter: {
    height: spacing.md,
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.xl,
  },
  emptyBox: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyLogo: {
    width: 72,
    height: 66,
    opacity: 0.7,
  },
  emptyText: {
    fontSize: typography.body,
    color: chatPalette.inkSecondary,
    textAlign: 'center',
  },
  emptyRetryWrap: {
    marginTop: spacing.xs,
    minWidth: 140,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
    backgroundColor: chatPalette.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: chatPalette.border,
  },
  inputWrap: {
    flex: 1,
    minWidth: 0,
  },
  composerInput: {
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: chatPalette.canvas,
    borderColor: chatPalette.border,
    paddingHorizontal: spacing.lg,
    color: chatPalette.ink,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: chatPalette.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: chatPalette.primaryDisabled,
  },
  sendButtonPressed: {
    backgroundColor: chatPalette.primaryDeep,
  },
  sendIcon: {
    marginLeft: 2,
  },
  imagePickerButton: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: chatPalette.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imagePickerButtonDisabled: {
    opacity: 0.45,
  },
  uploadBar: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: chatPalette.surfaceTint,
    borderTopWidth: 1,
    borderTopColor: chatPalette.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  uploadThumb: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: chatPalette.border,
  },
  uploadBody: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  uploadTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  uploadFileName: {
    flex: 1,
    fontSize: typography.caption,
    fontWeight: '600',
    color: chatPalette.ink,
  },
  uploadSizeText: {
    fontSize: 11,
    color: chatPalette.inkSecondary,
  },
  progressTrack: {
    height: 5,
    borderRadius: radius.pill,
    backgroundColor: chatPalette.border,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: chatPalette.primary,
  },
  uploadStatusText: {
    fontSize: 11,
    fontWeight: '500',
    color: chatPalette.directText,
  },
  uploadErrorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  uploadErrorText: {
    flex: 1,
    fontSize: 11,
    color: '#B91C1C',
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    backgroundColor: chatPalette.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.sm,
  },
  sheetTitle: {
    fontSize: typography.heading,
    fontWeight: '700',
    color: chatPalette.ink,
  },
  sheetSubtitle: {
    fontSize: typography.caption,
    color: chatPalette.inkSecondary,
    marginBottom: spacing.xs,
  },
  sheetOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 12,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: chatPalette.canvas,
  },
  sheetOptionPressed: {
    backgroundColor: chatPalette.surfaceTint,
  },
  sheetOptionIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: chatPalette.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetOptionText: {
    fontSize: typography.body,
    fontWeight: '600',
    color: chatPalette.ink,
  },
  sheetCancelBtn: {
    marginTop: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: chatPalette.border,
  },
  sheetCancelText: {
    fontSize: typography.body,
    fontWeight: '600',
    color: chatPalette.inkSecondary,
  },
});