import { Client, IMessage, StompSubscription } from '@stomp/stompjs';
import * as Crypto from 'expo-crypto';
import 'text-encoding';

export type Week2EnvelopeType =
  | 'MESSAGE'
  | 'ACK_SERVER'
  | 'ACK_PERSISTED'
  | 'ERROR'
  | 'PING'
  | 'PONG';

export interface RealtimeEnvelope<TPayload = Record<string, unknown>> {
  protocolVersion: '1.0';
  type: Week2EnvelopeType;
  requestId: string; // UUID
  messageId?: string; // Bắt buộc cho MESSAGE, ACK_SERVER, ACK_PERSISTED (UUID)
  conversationId: string; // Chuỗi ID số dương (vd "101"), "_control" cho PING/PONG/ERROR
  payload: TPayload;
}

export interface IncomingMessagePayload {
  text: string;
  senderId: string;
  sentAt: string; // ISO 8601 UTC (Z)
  seq?: string;
}

export interface AckServerPayload {
  storedAt: string; // ISO 8601 UTC (Z)
  seq?: string;
}

export interface ErrorPayload {
  code: string;
  message: string;
  retryable: boolean;
  retryAfterSeconds?: number;
}

export interface ConnectOptions {
  wssUrl: string; // Ví dụ: wss://<backend-host>/ws/v1/realtime
  virtualHost: string; // <stomp-host> do Backend cấp
  accessToken: string; // Access JWT (không truyền qua URL)
  onReady?: () => void; // Gọi khi đã nhận PONG sẵn sàng gửi tin
  onMessage?: (env: RealtimeEnvelope<IncomingMessagePayload>) => void;
  onAckServer?: (env: RealtimeEnvelope<AckServerPayload>) => void;
  onError?: (env: RealtimeEnvelope<ErrorPayload>) => void;
  onStompError?: (errorCode: string | undefined, message: string) => void;
  onClose?: () => void;
}

const DEST_SUBSCRIBE = '/user/queue/realtime';
const DEST_SEND_MESSAGE = '/app/realtime/messages';
const DEST_SEND_PING = '/app/realtime/ping';
const MAX_TEXT_CODEPOINTS = 4000;

class WebSocketService {
  private client: Client | null = null;
  private subscription: StompSubscription | null = null;
  private pendingPingId: string | null = null;
  private pingTimeout: ReturnType<typeof setTimeout> | null = null;
  private isReady = false;

  /**
   * Kết nối STOMP 1.2 -> SUBSCRIBE /user/queue/realtime -> Gửi PING -> Chờ PONG
   */
  connect(options: ConnectOptions) {
    this.disconnect();

    this.client = new Client({
      brokerURL: options.wssUrl,
      stompVersions: {
        // Bắt buộc STOMP 1.2 qua subprotocol v12.stomp
        protocolVersions: () => ['1.2'],
      } as never,
      connectHeaders: {
        'accept-version': '1.2',
        host: options.virtualHost,
        'heart-beat': '10000,10000',
        Authorization: `Bearer ${options.accessToken}`,
      },
      reconnectDelay: 5000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      onConnect: () => {
        this.isReady = false;

        // 1. SUBSCRIBE queue riêng của user
        this.subscription = this.client!.subscribe(
          DEST_SUBSCRIBE,
          (frame: IMessage) => {
            if (!frame.body) return;
            try {
              const envelope = JSON.parse(frame.body) as RealtimeEnvelope;
              this.handleIncomingEnvelope(envelope, options);
            } catch (err) {
              console.error('[WS] Lỗi parse JSON envelope:', err);
            }
          },
          { id: 'realtime-1', ack: 'auto' }
        );

        // 2. Sau SUBSCRIBE, gửi PING để xác nhận queue sẵn sàng
        this.sendPing(options.onClose);
      },
      onStompError: (frame) => {
        const errorCode = frame.headers['x-uth-error-code'];
        const message = frame.headers['message'] || 'Lỗi STOMP';
        console.error('[WS] STOMP ERROR:', errorCode, message);
        options.onStompError?.(errorCode, message);
      },
      onWebSocketClose: () => {
        this.clearPingState();
        this.isReady = false;
        options.onClose?.();
      },
    });

    this.client.activate();
  }

  private handleIncomingEnvelope(envelope: RealtimeEnvelope, options: ConnectOptions) {
    switch (envelope.type) {
      case 'PONG':
        if (this.pendingPingId && envelope.requestId === this.pendingPingId) {
          this.clearPingState();
          this.isReady = true;
          options.onReady?.();
        }
        break;
      case 'MESSAGE':
        options.onMessage?.(envelope as unknown as RealtimeEnvelope<IncomingMessagePayload>);
        break;
      case 'ACK_SERVER':
        options.onAckServer?.(envelope as unknown as RealtimeEnvelope<AckServerPayload>);
        break;
      case 'ERROR':
        options.onError?.(envelope as unknown as RealtimeEnvelope<ErrorPayload>);
        break;
      default:
        break;
    }
  }

  /**
   * Gửi PING kiểm tra queue sẵn sàng (timeout 10 giây theo tài liệu)
   */
  private sendPing(onTimeoutClose?: () => void) {
    if (!this.client?.connected) return;

    const requestId = Crypto.randomUUID();
    this.pendingPingId = requestId;

    const envelope: RealtimeEnvelope<Record<string, never>> = {
      protocolVersion: '1.0',
      type: 'PING',
      requestId,
      conversationId: '_control',
      payload: {},
    };

    this.client.publish({
      destination: DEST_SEND_PING,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(envelope),
    });

    // Nếu 10s không có PONG thì đóng socket để reconnect
    this.pingTimeout = setTimeout(() => {
      console.warn('[WS] Timeout chờ PONG (10s), đóng socket.');
      this.client?.forceDisconnect();
      onTimeoutClose?.();
    }, 10000);
  }

  /**
   * Gửi tin nhắn văn bản tới /app/realtime/messages
   * Nếu truyền existingMessageId (khi retry tin LOCAL_PENDING), giữ nguyên messageId và tạo requestId mới.
   */
  sendMessage(
    conversationId: string,
    text: string,
    existingMessageId?: string
  ): { requestId: string; messageId: string } | null {
    // Kiểm tra dữ liệu đầu vào theo contract
    if (!text || text.trim().length === 0) {
      throw new Error('Tin nhắn phải có ít nhất một ký tự khác khoảng trắng.');
    }
    const codePointCount = Array.from(text).length;
    if (codePointCount > MAX_TEXT_CODEPOINTS) {
      throw new Error(`Tin nhắn vượt quá ${MAX_TEXT_CODEPOINTS} ký tự.`);
    }

    if (!this.client?.connected || !this.isReady) {
      console.warn('[WS] Chưa sẵn sàng (chưa có PONG), giữ tin ở LOCAL_PENDING.');
      return null;
    }

    const requestId = Crypto.randomUUID();
    const messageId = existingMessageId ?? Crypto.randomUUID();

    const envelope: RealtimeEnvelope<{ text: string }> = {
      protocolVersion: '1.0',
      type: 'MESSAGE',
      requestId,
      messageId,
      conversationId: String(conversationId),
      payload: { text },
    };

    this.client.publish({
      destination: DEST_SEND_MESSAGE,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(envelope),
    });

    return { requestId, messageId };
  }

  private clearPingState() {
    if (this.pingTimeout) {
      clearTimeout(this.pingTimeout);
      this.pingTimeout = null;
    }
    this.pendingPingId = null;
  }

  disconnect() {
    this.clearPingState();
    this.isReady = false;
    this.subscription?.unsubscribe();
    this.subscription = null;
    this.client?.deactivate();
    this.client = null;
  }
}

export const wsService = new WebSocketService();
