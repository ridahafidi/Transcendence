const ASSISTANT_URL = process.env.ASSISTANT_URL ?? 'http://assistant:8000';
const ASSISTANT_TIMEOUT_MS = 90_000;

export interface AssistantReply {
    reply: string;
    toolsUsed: string[];
}

export class AssistantRateLimitError extends Error {
    readonly retryAfterSeconds: number;

    constructor(retryAfterSeconds: number) {
        super('Assistant rate limit exceeded');
        this.retryAfterSeconds = retryAfterSeconds;
    }
}

interface AskAssistantInput {
    userId: string;
    workspaceId: string | null;
    message: string;
    accessToken: string;
    onDelta: (text: string) => void;
}

export async function askAssistant(input: AskAssistantInput): Promise<AssistantReply> {
    const response = await fetch(`${ASSISTANT_URL}/chat`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-Internal-Token': process.env.ASSISTANT_INTERNAL_TOKEN ?? '',
            Cookie: `access_token=${input.accessToken}`,
        },
        body: JSON.stringify({
            user_id: Number(input.userId),
            workspace_id: input.workspaceId === null ? null : Number(input.workspaceId),
            message: input.message,
        }),
        signal: AbortSignal.timeout(ASSISTANT_TIMEOUT_MS),
    });

    if (response.status === 429) {
        throw new AssistantRateLimitError(Number(response.headers.get('Retry-After')) || 60);
    }
    if (!response.ok || !response.body) {
        throw new Error(`Assistant responded with HTTP ${response.status}`);
    }

    // The body is newline-delimited JSON; a network chunk can end mid-line.
    const decoder = new TextDecoder();
    let buffer = '';
    for await (const chunk of response.body) {
        buffer += decoder.decode(chunk, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
            const event = JSON.parse(line) as {
                type?: string;
                text?: unknown;
                reply?: unknown;
                tools_used?: unknown;
            };

            if (event.type === 'delta' && typeof event.text === 'string') {
                input.onDelta(event.text);
            } else if (event.type === 'done' && typeof event.reply === 'string') {
                return {
                    reply: event.reply,
                    toolsUsed: Array.isArray(event.tools_used) ? event.tools_used.map(String) : [],
                };
            } else {
                throw new Error('Assistant failed while generating the reply');
            }
        }
    }

    throw new Error('Assistant stream ended early');
}
