export { ChatScreen, type ChatScreenProps } from './ChatScreen';
export { ChatImageBubble, type ChatImageBubbleProps } from './ChatImageBubble';
export {
  encodeAttachmentMessageText,
  formatAttachmentPreviewText,
  formatByteSize,
  parseAttachmentMessageText,
  type ChatAttachmentKind,
  type ChatAttachmentRef,
  type ParsedAttachmentMessage,
} from './attachmentMessage';
export {
  MAX_DOCUMENT_BYTES,
  MAX_IMAGE_BYTES,
  getAttachmentDownloadUrl,
  isUploadCancelledError,
  normalizeAttachmentCandidate,
  uploadConversationAttachment,
  type UploadFileCandidate,
  type UploadProgressEvent,
  type UploadedAttachmentMetadata,
} from './attachmentUpload';
export {
  captureImageFromCamera,
  pickImageFromLibrary,
  type PickImageResult,
} from './imagePicker';
export {
  ConversationListScreen,
  type ConversationListScreenProps,
} from './ConversationListScreen';
export {
  CreateGroupScreen,
  type CreateGroupPayload,
  type CreateGroupScreenProps,
  type DirectoryUser,
} from './CreateGroupScreen';
export {
  NewDirectChatScreen,
  type NewDirectChatScreenProps,
} from './NewDirectChatScreen';
export {
  createGroupConversation,
  createOrGetDirectConversation,
  searchUsers,
  syncConversationMessages,
  type ApiDirectoryUser,
  type CreateGroupConversationInput,
  type SyncConversationMessagesOptions,
} from './chatApi';
export {
  InAppNotificationBanner,
  type InAppNotificationBannerProps,
} from './InAppNotificationBanner';
export {
  RealtimeChatProvider,
  useRealtimeChat,
  type IncomingNotification,
  type MessageSendError,
  type RealtimeChatContextValue,
} from './RealtimeChatContext';
export { UTH_ROBOT_LOGO, chatPalette } from './chatTheme';
export { type ApiConversationItem } from './chatApi';
export {
  sortConversationsByLatestActivity,
  type OrderedConversationCandidate,
} from './conversationOrdering';
export { INITIAL_HISTORY_STATE, type RoomHistoryState } from './messageHistoryManager';
export {
  formatConversationListTime,
  formatMessageTime,
  getConversationSubtitle,
  type TimelineMessageItem,
} from './messageTimeline';
export {
  MOCK_CONVERSATIONS,
  MOCK_CURRENT_USER,
  MOCK_MESSAGES_BY_CONVERSATION,
} from './mockData';
export {
  markConversationRead,
  sendMockMessage,
  useMockChatStore,
} from './mockChatStore';
export type { RealtimeStatus } from '@/services/realtime/websocket';

export {
  GroupDetailsScreen,
  type GroupDetailsScreenProps,
  type GroupMemberItem,
} from './GroupDetailsScreen';
export {
  addGroupMembers,
  fetchConversations,
  leaveGroupConversation,
  type ApiConversationMember,
} from './chatApi';