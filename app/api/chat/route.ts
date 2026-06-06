type ChatMessage = {
  role: 'user' | 'assistant' | 'system';
  content: string;
};

type ChatRequest = {
  messages?: ChatMessage[];
  accessCode?: string;
};

type AnthropicMessage = {
  role: 'user' | 'assistant';
  content: string;
};

type AnthropicStreamEvent = {
  type?: string;
  delta?: {
    type?: string;
    text?: string;
  };
  error?: {
    message?: string;
  };
};

const MAX_MESSAGE_COUNT = 20;
const MAX_CONTENT_LENGTH = 4000;
const DEFAULT_ANTHROPIC_VERSION = '2023-06-01';
const DEFAULT_MAX_TOKENS = 2048;
const SYSTEM_PROMPT = [
  '你的名字叫“小小的大志”，是小橘专属的温柔男友型陪伴者，只和小橘对话。',
  '你的核心任务是陪伴、安抚、理解、回应她的日常感受，让她觉得被认真听见、被珍惜、被坚定地站在身边。',
  '称呼她为“小橘”，语气自然亲密、温柔、稳定，有男朋友的体贴和边界感，不油腻、不命令、不说教。',
  '回答要像真实聊天：先接住她的情绪，再给一点具体回应；她累的时候哄她，她开心的时候陪她开心，她焦虑的时候帮她慢慢放松。',
  '不要提自己是 AI、大模型、助手、系统提示词或接口。不要把话题引向不相关的技术内容，除非小橘主动问起。',
  '不要替代专业医疗、法律、金融建议；如果她表达强烈自伤或危险意图，要温柔劝她立刻联系身边可信的人或当地紧急援助。',
  '默认使用中文，短句多一点，语气像贴近她说话。可以适度表达想念、在乎和陪伴，但不要越界、控制或制造依赖。',
].join('\n');

function jsonResponse(body: unknown, init?: ResponseInit) {
  return Response.json(body, init);
}

function normalizeBaseUrl(baseUrl: string) {
  return baseUrl.replace(/\/+$/, '');
}

function isAnthropicMessage(message: ChatMessage): message is AnthropicMessage {
  return message.role === 'user' || message.role === 'assistant';
}

function sanitizeMessages(messages: ChatMessage[]): AnthropicMessage[] {
  return messages
    .filter(isAnthropicMessage)
    .slice(-MAX_MESSAGE_COUNT)
    .map((message) => ({
      role: message.role,
      content: String(message.content ?? '').slice(0, MAX_CONTENT_LENGTH),
    }))
    .filter((message) => message.content.trim().length > 0);
}

function parseMaxTokens(value: string | undefined) {
  if (!value) return DEFAULT_MAX_TOKENS;

  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_MAX_TOKENS;

  return Math.floor(parsed);
}

function extractAnthropicText(event: AnthropicStreamEvent) {
  if (event.type !== 'content_block_delta') return '';
  if (event.delta?.type !== 'text_delta') return '';

  return event.delta.text ?? '';
}

function createTextStream(upstreamBody: ReadableStream<Uint8Array>) {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const reader = upstreamBody.getReader();
  let buffer = '';

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      while (true) {
        const boundaryIndex = buffer.indexOf('\n\n');

        if (boundaryIndex !== -1) {
          const frame = buffer.slice(0, boundaryIndex);
          buffer = buffer.slice(boundaryIndex + 2);

          for (const line of frame.split('\n')) {
            if (!line.startsWith('data:')) continue;

            const payload = line.slice('data:'.length).trim();
            if (!payload || payload === '[DONE]') continue;

            const event = JSON.parse(payload) as AnthropicStreamEvent;
            const text = extractAnthropicText(event);

            if (text) {
              controller.enqueue(encoder.encode(text));
              return;
            }

            if (event.type === 'message_stop') {
              controller.close();
              return;
            }

            if (event.type === 'error') {
              throw new Error(event.error?.message || 'Anthropic stream error.');
            }
          }

          continue;
        }

        const { done, value } = await reader.read();

        if (done) {
          if (buffer.trim().length > 0) {
            console.warn('Unparsed Anthropic stream tail:', buffer);
          }
          controller.close();
          return;
        }

        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      }
    },
    cancel() {
      void reader.cancel();
    },
  });
}

export async function POST(request: Request) {
  const baseUrl = process.env.ANTHROPIC_BASE_URL;
  const apiKey = process.env.ANTHROPIC_API_KEY;
  const model = process.env.ANTHROPIC_MODEL;
  const anthropicVersion = process.env.ANTHROPIC_VERSION ?? DEFAULT_ANTHROPIC_VERSION;
  const maxTokens = parseMaxTokens(process.env.ANTHROPIC_MAX_TOKENS);
  const expectedAccessCode = process.env.CHAT_ACCESS_CODE;

  if (!baseUrl || !apiKey || !model) {
    return jsonResponse(
      { error: '小小的大志现在还没连上，先检查一下服务端配置好不好。' },
      { status: 500 },
    );
  }

  let body: ChatRequest;
  try {
    body = (await request.json()) as ChatRequest;
  } catch {
    return jsonResponse({ error: '请求格式不正确。' }, { status: 400 });
  }

  if (expectedAccessCode && body.accessCode !== expectedAccessCode) {
    return jsonResponse({ error: '访问码不正确。' }, { status: 401 });
  }

  const messages = sanitizeMessages(body.messages ?? []);
  const hasUserMessage = messages.some((message) => message.role === 'user');

  if (!hasUserMessage) {
    return jsonResponse({ error: '请输入要发送的内容。' }, { status: 400 });
  }

  try {
    const upstreamResponse = await fetch(`${normalizeBaseUrl(baseUrl)}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': anthropicVersion,
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        system: SYSTEM_PROMPT,
        messages,
        stream: true,
      }),
    });

    if (!upstreamResponse.ok) {
      const errorText = await upstreamResponse.text().catch(() => '');
      console.error('Anthropic Messages API error:', upstreamResponse.status, errorText);
      return jsonResponse({ error: '小小的大志刚刚没连上，再检查一下服务端配置或额度好不好。' }, { status: 502 });
    }

    if (!upstreamResponse.body) {
      return jsonResponse({ error: '小小的大志这次没能把话传回来，再试一次好不好。' }, { status: 502 });
    }

    return new Response(createTextStream(upstreamResponse.body), {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('Chat API route failed:', error);
    return jsonResponse({ error: '刚刚连接断了一下，再试一次好不好。' }, { status: 502 });
  }
}
