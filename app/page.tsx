'use client';

import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';

type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
};

const MAX_CONTENT_LENGTH = 4000;
const QUICK_PROMPTS = [
  '今天有点累，想被你抱抱',
  '我有点焦虑，你哄哄我',
  '今天发生了一件小事想跟你说',
];
const NAV_ACTIONS = [
  { label: '晚安陪伴', prompt: '我准备睡觉啦，想听你温柔地陪我说几句晚安' },
  { label: '情绪抱抱', prompt: '我现在心里有点乱，你慢慢陪我待一会儿好不好' },
];

const INITIAL_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  content: '小橘，小小的大志在呢。今天想先抱抱你，还是慢慢听你说说发生了什么？',
};

function createId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export default function HomePage() {
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_MESSAGE]);
  const [input, setInput] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const canSend = input.trim().length > 0 && !isLoading;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isLoading]);

  function fillPrompt(prompt: string) {
    setInput(prompt);
    setError('');
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }

  function resetChat() {
    setMessages([INITIAL_MESSAGE]);
    setInput('');
    setError('');
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }

  async function sendMessage(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();

    const content = input.trim();
    if (!content || isLoading) return;

    if (content.length > MAX_CONTENT_LENGTH) {
      setError(`单条消息最多 ${MAX_CONTENT_LENGTH} 个字符。`);
      return;
    }

    const userMessage: ChatMessage = {
      id: createId(),
      role: 'user',
      content,
    };

    const nextMessages = [...messages.filter((message) => message.id !== INITIAL_MESSAGE.id), userMessage];
    setMessages(nextMessages);
    setInput('');
    setError('');
    setIsLoading(true);
    let assistantMessageId = '';

    try {
      assistantMessageId = createId();
      const decoder = new TextDecoder();
      let reply = '';

      setMessages((current) => [
        ...current,
        {
          id: assistantMessageId,
          role: 'assistant',
          content: '',
        },
      ]);

      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accessCode: accessCode.trim() || undefined,
          messages: nextMessages.map(({ role, content }) => ({ role, content })),
        }),
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || '请求失败，请稍后再试。');
      }

      if (!response.body) {
        throw new Error('浏览器没有收到可读取的回复流。');
      }

      const reader = response.body.getReader();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        if (!chunk) continue;

        reply += chunk;
        setMessages((current) =>
          current.map((message) =>
            message.id === assistantMessageId
              ? {
                  ...message,
                  content: reply,
                }
              : message,
          ),
        );
      }

      const tail = decoder.decode();
      if (tail) {
        reply += tail;
        setMessages((current) =>
          current.map((message) =>
            message.id === assistantMessageId
              ? {
                  ...message,
                  content: reply,
                }
              : message,
          ),
        );
      }

      if (!reply.trim()) {
        throw new Error('这次没有收到回复，再跟我说一遍好不好。');
      }
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : '刚刚连接断了一下，再试一次好不好。');
      setMessages((current) =>
        current.filter((message) => message.id !== userMessage.id && message.id !== assistantMessageId),
      );
      setInput(content);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    } finally {
      setIsLoading(false);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  }

  return (
    <main className="shell">
      <aside className="sidebar" aria-label="应用导航">
        <div className="brand">
          <div className="brand-mark">志</div>
          <div>
            <strong>小小的大志</strong>
            <span>只陪小橘聊天</span>
          </div>
        </div>
        <nav className="nav-list" aria-label="聊天功能">
          <button className="nav-item active" onClick={resetChat} type="button">新对话</button>
          {NAV_ACTIONS.map((action) => (
            <button className="nav-item" key={action.label} onClick={() => fillPrompt(action.prompt)} type="button">
              {action.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-note">
          <span className="status-dot" />
          这里一直给小橘留着灯
        </div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">小橘专属陪伴</p>
            <h1>小橘，小小的大志在等你。</h1>
          </div>
          <div className="status-card">
            <span className="status-dot" />
            <span>我在，慢慢说</span>
          </div>
        </header>

        <section className="chat-card" aria-label="聊天区域">
          <div className="messages">
            {messages.map((message) => (
              <article className={`message ${message.role}`} key={message.id}>
                <div className="avatar">{message.role === 'user' ? '橘' : '志'}</div>
                <div className={`bubble ${!message.content ? 'muted' : ''}`}>
                  {message.content || (
                    <>
                      <span className="typing-dot" />
                      正在认真听小橘说
                    </>
                  )}
                </div>
              </article>
            ))}
            <div ref={messagesEndRef} />
          </div>

          <form className="composer" onSubmit={sendMessage}>
            <div className="quick-prompts" aria-label="快捷提问">
              {QUICK_PROMPTS.map((prompt) => (
                <button key={prompt} onClick={() => fillPrompt(prompt)} type="button">
                  {prompt}
                </button>
              ))}
            </div>

            <label className="access-code">
              <span>访问码</span>
              <input
                autoComplete="off"
                onChange={(event) => setAccessCode(event.target.value)}
                placeholder="可选，有专属访问码就写在这里"
                type="password"
                value={accessCode}
              />
            </label>

            {error ? <p className="error">{error}</p> : null}

            <div className="input-row">
              <textarea
                maxLength={MAX_CONTENT_LENGTH}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="小橘想说什么都可以，Enter 发送，Shift + Enter 换行"
                ref={inputRef}
                rows={3}
                value={input}
              />
              <button disabled={!canSend} type="submit">
                {isLoading ? '发送中' : '发送'}
              </button>
            </div>
            <div className="hint">
              <span>{input.length}/{MAX_CONTENT_LENGTH}</span>
              <span>小小的大志会一句一句慢慢回你。</span>
            </div>
          </form>
        </section>
      </section>
    </main>
  );
}
