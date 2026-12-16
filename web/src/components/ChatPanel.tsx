import { useLayoutEffect, useRef, useState, type FormEvent, type UIEvent } from 'react';
import { Link2, UserMinus, UserPlus } from 'lucide-react';
import { describeGroupEvent } from '@/data/groupMembership';
import type { ChatMessage, ConversationItem } from '../data/mockChat';
import { AvatarBadge } from './AvatarBadge';
import { Icon } from './Icons';

export interface ChatScrollPosition {
  top: number;
  followLatest: boolean;
}

const NEAR_BOTTOM_PX = 80;

const groupEventIcons = {
  'member-added': UserPlus,
  'member-removed': UserMinus,
  'invite-joined': Link2,
};

function GroupEventMessage({ event, time }: { event: NonNullable<ChatMessage['groupEvent']>; time: string }) {
  const EventIcon = groupEventIcons[event.type];
  const { actor, action, ending } = describeGroupEvent(event);
  const occurredAt = new Date(event.occurredAt);
  const olderDate = occurredAt.toDateString() !== new Date().toDateString()
    ? occurredAt.toLocaleDateString('vi-VN')
    : '';

  return (
    <article aria-label="Thông báo hệ thống" className="mx-auto max-w-full text-center font-sans">
      <div className="inline-flex max-w-full items-center gap-2 rounded-2xl bg-uth-mint-soft px-2.5 py-1.5 text-xs leading-relaxed text-uth-deeper dark:bg-uth-deeper dark:text-uth-mint">
        <EventIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <p className="min-w-0 break-words">
          {actor && <strong>{actor}</strong>}{action}<strong>{event.member.name}</strong>{ending}
        </p>
      </div>
      <time dateTime={event.occurredAt} className="mt-1 block text-[11px] text-muted-foreground">
        {olderDate ? `${time} · ${olderDate}` : time}
      </time>
    </article>
  );
}

interface ChatPanelProps {
  conversation: ConversationItem;
  messages: ChatMessage[];
  panelOpen: boolean;
  onTogglePanel: () => void;
  onSendMessage: (text: string) => void;
  scrollPositions: Map<string, ChatScrollPosition>;
  visible: boolean;
  onShowConversations?: () => void;
}

export function ChatPanel({
  conversation,
  messages,
  panelOpen,
  onTogglePanel,
  onSendMessage,
  scrollPositions,
  visible,
  onShowConversations,
}: ChatPanelProps) {
  const [draft, setDraft] = useState('');
  const messagesRef = useRef<HTMLDivElement>(null);
  const messageContentRef = useRef<HTMLDivElement>(null);
  const conversationId = conversation.id;

  useLayoutEffect(() => {
    const viewport = messagesRef.current;
    const content = messageContentRef.current;
    if (!visible || !viewport || !content) return;

    const saved = scrollPositions.get(conversationId);
    viewport.scrollTop = saved && !saved.followLatest ? saved.top : viewport.scrollHeight;

    // Keep the bottom in view when wrapping, fonts or the keyboard resize the chat.
    const observer = new ResizeObserver(() => {
      if (viewport.clientHeight && scrollPositions.get(conversationId)?.followLatest !== false) {
        viewport.scrollTop = viewport.scrollHeight;
      }
    });
    observer.observe(viewport);
    observer.observe(content);
    return () => observer.disconnect();
  }, [conversationId, messages, scrollPositions, visible]);

  function rememberScroll(event: UIEvent<HTMLDivElement>) {
    const { clientHeight, scrollHeight, scrollTop } = event.currentTarget;
    if (!visible || !clientHeight) return;
    scrollPositions.set(conversationId, {
      top: scrollTop,
      followLatest: scrollHeight - clientHeight - scrollTop <= NEAR_BOTTOM_PX,
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    onSendMessage(text);
    setDraft('');
  }

  return (
    <section className="chat" aria-label={`Hội thoại ${conversation.name}`}>
      <header className="chathead">
        {onShowConversations && (
          <button
            type="button"
            className="icon chat-back"
            aria-label="Danh sách trò chuyện"
            title="Danh sách trò chuyện"
            onClick={onShowConversations}
          >
            <Icon name="arrowLeft" size={19} />
          </button>
        )}
        <AvatarBadge
          kind={conversation.avatarKind}
          initials={conversation.initials}
          avatarUrl={conversation.avatarUrl}
        />
        <div key={conversationId} className="title chathead-pop">
          <strong>{conversation.name}</strong>
          <small>
            {conversation.isGroup
              ? `${conversation.memberCount ?? 0} thành viên`
              : 'Trò chuyện cá nhân'}
          </small>
        </div>

        <div className="tools">
          <button type="button" className="icon" title="Gọi video" aria-label="Gọi video">
            <Icon name="video" />
          </button>
          <button type="button" className="icon" title="Gọi thoại" aria-label="Gọi thoại">
            <Icon name="phone" />
          </button>
          <button
            type="button"
            className="icon"
            title="Tìm kiếm tin nhắn"
            aria-label="Tìm kiếm tin nhắn"
          >
            <Icon name="search" />
          </button>
          <button
            type="button"
            className={`icon${panelOpen ? ' active' : ''}`}
            title={panelOpen ? 'Ẩn thông tin nhóm' : 'Hiện thông tin nhóm'}
            aria-label="Ẩn/hiện thông tin nhóm"
            aria-expanded={panelOpen}
            onClick={onTogglePanel}
          >
            <Icon name="panel" />
          </button>
        </div>
      </header>

      <div
        className="messages"
        ref={messagesRef}
        role="region"
        aria-label="Lịch sử tin nhắn"
        tabIndex={0}
        onScroll={rememberScroll}
      >
        <div
          key={conversationId}
          className="messages-content chat-thread-pop"
          ref={messageContentRef}
        >
          <div className="date">Hôm nay</div>

          {messages.map((msg) =>
            msg.groupEvent ? (
              <GroupEventMessage key={msg.id} event={msg.groupEvent} time={msg.time} />
            ) : msg.mine ? (
              <article className="mine" key={msg.id}>
                <div className="bubble">{msg.text}</div>
                {/* Thời gian và biểu tượng đã xem đặt ở DƯỚI tin nhắn */}
                <div className="mine-meta">
                  <span>{msg.time}</span>
                  {msg.seen ? (
                    <span className="seen-icon" title="Đã xem">
                      <Icon name="checkDouble" size={15} />
                      Đã xem
                    </span>
                  ) : (
                    <span>· Đã gửi</span>
                  )}
                </div>
              </article>
            ) : (
              <article className="message" key={msg.id}>
                <AvatarBadge
                  kind={msg.senderAvatar ?? 'person-teal'}
                  initials={msg.senderInitials}
                  size="small"
                />
                <div className="msgcontent">
                  <div className="sender">
                    <b>{msg.senderName}</b>
                    <small>{msg.time}</small>
                  </div>
                  <div className="bubble">
                    {msg.text}
                    {msg.attachment && (
                      <div className="attachment">
                        <span className={`filetype ${msg.attachment.kind}`}>
                          {msg.attachment.kind === 'word' ? (
                            'W'
                          ) : msg.attachment.kind === 'pdf' ? (
                            'PDF'
                          ) : (
                            <Icon name="picture" />
                          )}
                        </span>
                        <span>
                          <strong>{msg.attachment.fileName}</strong>
                          <small>{msg.attachment.size}</small>
                        </span>
                        <button type="button" className="icon" title="Tải tệp" aria-label="Tải tệp">
                          <Icon name="download" />
                        </button>
                      </div>
                    )}
                  </div>
                  {msg.reactions && msg.reactions.length > 0 && (
                    <div className="reactions">
                      {msg.reactions.map((reaction) => (
                        <span key={reaction}>{reaction}</span>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            ),
          )}
        </div>
      </div>

      <form className="composer" onSubmit={handleSubmit}>
        <button type="button" className="icon" title="Thêm nội dung" aria-label="Thêm nội dung">
          <Icon name="plus" />
        </button>
        <div className="field">
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Nhập tin nhắn..."
            aria-label="Nhập tin nhắn"
          />
          <button type="button" className="icon" title="Emoji" aria-label="Emoji">
            <Icon name="smile" />
          </button>
          <button type="button" className="icon" title="Đính kèm" aria-label="Đính kèm">
            <Icon name="clip" />
          </button>
        </div>
        <button type="submit" className="send" aria-label="Gửi tin nhắn" disabled={!draft.trim()}>
          <Icon name="send" />
        </button>
      </form>
    </section>
  );
}
