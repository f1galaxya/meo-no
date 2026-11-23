import { useEffect, useRef, useState } from 'react';
import type { ChatMessage } from '../shared/protocol.ts';
import { Avatar } from './Avatar.tsx';

interface ChatPanelProps {
  messages: ChatMessage[];
  myId: string;
  onSend: (text: string) => void;
  variant?: 'panel' | 'sidebar';
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

function formatTime(ts: number): string {
  try {
    const d = new Date(ts);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  } catch {
    return '';
  }
}

export function ChatPanel({
  messages,
  myId,
  onSend,
  variant = 'panel',
  collapsed: sidebarCollapsed = false,
  onToggleCollapse,
}: ChatPanelProps) {
  const [text, setText] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const [unread, setUnread] = useState(0);
  const lastSeenCountRef = useRef(messages.length);
  const listRef = useRef<HTMLUListElement | null>(null);
  const isSidebar = variant === 'sidebar';

  useEffect(() => {
    if (!isSidebar && collapsed) {
      if (messages.length > lastSeenCountRef.current) {
        setUnread((u) => u + (messages.length - lastSeenCountRef.current));
      }
    } else {
      setUnread(0);
      if (listRef.current) {
        listRef.current.scrollTop = listRef.current.scrollHeight;
      }
    }
    lastSeenCountRef.current = messages.length;
  }, [messages.length, collapsed, isSidebar]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    onSend(trimmed);
    setText('');
  }

  const messageItems =
    messages.length === 0 ? (
      <li className="chat-empty">Chưa có tin nhắn nào. Hãy chào mọi người!</li>
    ) : (
      messages.map((msg) => (
        <li
          key={msg.id}
          className={`chat-item ${msg.playerId === myId ? 'mine' : ''}`}
        >
          <Avatar avatar={msg.avatar} name={msg.playerName} size="sm" />
          <div className="chat-body">
            <div className="chat-meta">
              <strong>{msg.playerName}</strong>
              <span>{formatTime(msg.sentAt)}</span>
            </div>
            <div className="chat-text">{msg.text}</div>
          </div>
        </li>
      ))
    );

  if (isSidebar) {
    return (
      <section className={`sidebar-section sidebar-chat ${sidebarCollapsed ? 'is-collapsed' : ''}`}>
        <div className="sidebar-section-header">
          <div className="row-wrap" style={{ gap: 6 }}>
            <h4>💬 Trò chuyện</h4>
            {messages.length > 0 && (
              <span className="sidebar-count">{messages.length}</span>
            )}
          </div>
          {onToggleCollapse && (
            <button
              type="button"
              className="btn btn-sm sidebar-fold-btn"
              onClick={onToggleCollapse}
              title={sidebarCollapsed ? 'Mở rộng khung trò chuyện' : 'Thu gọn khung trò chuyện'}
            >
              {sidebarCollapsed ? '▸ Mở rộng' : '▾ Thu gọn'}
            </button>
          )}
        </div>
        {!sidebarCollapsed && (
          <>
            <ul ref={listRef} className="chat-list sidebar-chat-list">
              {messageItems}
            </ul>
            <form className="sidebar-chat-form" onSubmit={handleSubmit}>
              <input
                className="input sidebar-chat-input"
                maxLength={200}
                placeholder="Nhắn gì đó..."
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={!text.trim()}
              >
                Gửi
              </button>
            </form>
          </>
        )}
      </section>
    );
  }

  return (
    <section className="panel" style={{ marginBottom: 0 }}>
      <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
        <h3 style={{ margin: 0 }}>
          💬 Trò chuyện
          {collapsed && unread > 0 && (
            <span className="badge badge-host">{unread} mới</span>
          )}
        </h3>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setCollapsed((c) => !c)}
        >
          {collapsed ? 'Mở chat' : 'Thu gọn'}
        </button>
      </div>

      {!collapsed && (
        <>
          <ul ref={listRef} className="chat-list">
            {messageItems}
          </ul>

          <form className="row-wrap" style={{ marginTop: 10 }} onSubmit={handleSubmit}>
            <input
              className="input"
              style={{ flex: 1 }}
              maxLength={200}
              placeholder="Nhắn gì đó (tối đa 200 ký tự)..."
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={!text.trim()}
            >
              Gửi
            </button>
          </form>
        </>
      )}
    </section>
  );
}
