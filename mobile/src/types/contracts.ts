/**
 * Kiểu dữ liệu dùng chung cho Mobile (Android + iOS) bám theo docs/contracts/ (v0.4).
 *
 * Quy tắc:
 * - File thuộc phần dùng chung: báo Leader bên kia trước khi thay đổi.
 * - Mọi ID (`id`, `senderId`, `conversationId`, `seq`) giữ dạng `string` (opaque), KHÔNG ép sang `number`.
 * - Timestamp trên wire là ISO-8601 UTC kết thúc bằng `Z`.
 * - Khi sửa trường dữ liệu theo Backend/Web, phải đối chiếu `docs/contracts/`.
 */

export const USER_ROLES = ['STUDENT', 'LECTURER', 'STAFF', 'ADMIN', 'SYSTEM_ADMIN'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export type SessionScope = 'standard';

export interface CurrentUser {
  id: string;
  /** Username đã cấp (MSSV giữ nguyên số 0 đầu hoặc username Admin). */
  identifier: string;
  displayName: string;
  roles: UserRole[];
}

export interface LoginRequest {
  identifier: string;
  password: string;
  rememberMe: boolean;
}

export interface MobileLoginResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  refreshToken: string;
  user: CurrentUser;
  sessionExpiresAt: string;
  sessionScope: SessionScope;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  requestId: string;
}

// --- Realtime / WebSocket STOMP (protocolVersion "1.0") ---

export const PROTOCOL_VERSION = '1.0' as const;
export const CONTROL_CONVERSATION_ID = '_control' as const;

export type Week2EnvelopeType = 'MESSAGE' | 'ACK_SERVER' | 'ACK_PERSISTED' | 'RECEIPT_UPDATE' | 'ERROR' | 'PING' | 'PONG';

export interface BaseEnvelope<TType extends Week2EnvelopeType, TPayload extends Record<string, unknown>> {
  protocolVersion: typeof PROTOCOL_VERSION;
  type: TType;
  requestId: string;
  messageId?: string;
  conversationId: string;
  payload: TPayload;
}

export interface MessageSendPayload {
  [key: string]: unknown;
  text: string;
}

export interface MessageEventPayload {
  [key: string]: unknown;
  text: string;
  senderId: string;
  sentAt: string;
  seq?: string;
}

export interface AckServerPayload {
  [key: string]: unknown;
  storedAt: string;
  seq?: string;
}

export interface ErrorEventPayload {
  [key: string]: unknown;
  code: string;
  message: string;
  retryable: boolean;
  retryAfterSeconds?: number;
}

export type Week2MessageSendEnvelope = BaseEnvelope<'MESSAGE', MessageSendPayload> & {
  messageId: string;
};

export type Week2MessageEventEnvelope = BaseEnvelope<'MESSAGE', MessageEventPayload> & {
  messageId: string;
};

export type Week2AckServerEnvelope = BaseEnvelope<'ACK_SERVER', AckServerPayload> & {
  messageId: string;
};

export type Week2ErrorEnvelope = BaseEnvelope<'ERROR', ErrorEventPayload> & {
  conversationId: typeof CONTROL_CONVERSATION_ID;
};

export type Week2PingEnvelope = BaseEnvelope<'PING', Record<string, never>> & {
  conversationId: typeof CONTROL_CONVERSATION_ID;
};

export type Week2PongEnvelope = BaseEnvelope<'PONG', Record<string, never>> & {
  conversationId: typeof CONTROL_CONVERSATION_ID;
};

export type Week2OutboundEnvelope =
  | Week2MessageEventEnvelope
  | Week2AckServerEnvelope
  | Week2PongEnvelope
  | Week2ErrorEnvelope;

// --- UI View Models dùng chung giữa Auth (Nhóm 9) và Chat (Nhóm 11) ---

export type MessageStatus = 'LOCAL_PENDING' | 'SENT_SERVER' | 'READ' | 'ERROR';

export interface ConversationSummary {
  id: string;
  name: string;
  isGroup: boolean;
  lastMessagePreview?: string;
  lastMessageAt?: string;
  unreadCount?: number;
}

export interface ChatMessageItem {
  messageId: string;
  conversationId: string;
  senderId: string;
  senderName?: string;
  text: string;
  sentAt: string;
  status: MessageStatus;
  isOwn: boolean;
}
