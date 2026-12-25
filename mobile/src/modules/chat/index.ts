export { ChatScreen, type ChatScreenProps } from './ChatScreen';
export {
  ConversationListScreen,
  type ConversationListScreenProps,
} from './ConversationListScreen';
export {
  MOCK_CONVERSATIONS,
  MOCK_CURRENT_USER,
  MOCK_MESSAGES_BY_CONVERSATION,
  formatMessageTime,
  getConversationSubtitle,
} from './mockData';
export {
  markConversationRead,
  sendMockMessage,
  useMockChatStore,
} from './mockChatStore';
