import type { Week2OutboundEnvelope } from '@/types/contracts';

export type RealtimeConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'ready' // Đã SUBSCRIBE /user/queue/realtime và nhận PONG hợp lệ
  | 'reconnecting'
  | 'error';

export interface RealtimeConnectOptions {
  wsUrl: string;
  stompHost: string;
  accessToken: string;
}

export interface SendMessageInput {
  requestId: string;
  messageId: string;
  conversationId: string;
  text: string;
}

/**
 * Interface dùng chung giữa Nhóm 9 (Android) và Nhóm 11 (iOS) cho W2-IOS-04.
 * Nhóm 11 chịu trách nhiệm implement client STOMP 1.2 thực tế trong thư mục này.
 * Lưu ý: KHÔNG tự thêm dependency `@stomp/stompjs` trước khi ba Leader duyệt.
 */
export interface RealtimeClient {
  connect(options: RealtimeConnectOptions): Promise<void>;
  disconnect(): Promise<void>;
  sendPing(requestId: string): void;
  sendMessage(input: SendMessageInput): void;
  getState(): RealtimeConnectionState;
  onStateChange(listener: (state: RealtimeConnectionState) => void): () => void;
  onEvent(listener: (event: Week2OutboundEnvelope) => void): () => void;
}
