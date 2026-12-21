const ASSISTANT_URL = process.env.ASSISTANT_URL ?? 'http://assistant:8000';
const ASSISTANT_TIMEOUT_MS = 90_000;

export interface AssistantReply {
    reply: string;
    toolsUsed: string[];
}

interface AskAssistantInput {
    userId: string;
    workspaceId: string | null;
    message: string;
    accessToken: string;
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

    if (!response.ok) {
        throw new Error(`Assistant responded with HTTP ${response.status}`);
    }

    const data = (await response.json()) as { reply?: unknown; tools_used?: unknown };
    if (typeof data.reply !== 'string') {
        throw new Error('Assistant returned an unexpected response');
    }

    return {
        reply: data.reply,
        toolsUsed: Array.isArray(data.tools_used) ? data.tools_used.map(String) : [],
    };
}
