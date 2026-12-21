from . import config, tools, rag
from .models import Context
import json, logging
from collections.abc import Iterator

logger = logging.getLogger(__name__)

def _escape(text: str) -> str:
    return text.replace("<", "&lt;").replace(">", "&gt;")

def build_input(message: str, chunks: list[dict[str, str]]) -> str:
    context = "\n\n".join(
        f"[source: {_escape(chunk['source'])}]\n{_escape(chunk['text'])}"
        for chunk in chunks
    ) or "(nothing found)"
    return f"""\
<context>
{context}
</context>


Request from the user:
{message}
"""


def function_result(ctx: Context, call) -> dict:
    output = tools.run(ctx, call["name"], call["arguments"])
    return {
        "type": "function_result",
        "name": call["name"],
        "call_id": call["id"],
        "result": json.dumps(output, default=str),
        "is_error": "error" in output,
    }


def stream_turn(state: dict, **request) -> Iterator[str]:
    """Stream one model turn: yield text, collect the interaction id and tool calls in state."""
    pending: dict[int, dict] = {}
    with config.client.interactions.create(
        model=config.GENERATION_MODEL,
        system_instruction=config.system_instruction(),
        tools=tools.TOOLS,
        stream=True,
        **request,
    ) as stream:
        for event in stream:
            if event.event_type in ("interaction.created", "interaction.completed"):
                state["id"] = event.interaction.id
            elif event.event_type == "step.start" and event.step.type == "function_call":
                pending[event.index] = {
                    "id": event.step.id,
                    "name": event.step.name,
                    "arguments": dict(event.step.arguments or {}),
                    "json": "",
                }
            elif event.event_type == "step.delta":
                if event.delta.type == "text":
                    yield event.delta.text
                elif event.delta.type == "arguments_delta":
                    pending[event.index]["json"] += event.delta.arguments or ""
            elif event.event_type == "error":
                raise RuntimeError(f"Generation stream failed: {event.error}")

    # Arguments arrive as JSON fragments; parse only once the turn is complete.
    for call in pending.values():
        if call["json"]:
            call["arguments"] = json.loads(call["json"])
    state["calls"] = list(pending.values())


def run(ctx: Context, message: str) -> Iterator[dict]:
    """Yield {"type": "delta"} events, then one {"type": "done"} with the full reply."""
    chunks = rag.retrieve(ctx, message) if ctx.workspace_id is not None else []
    used: list[str] = []
    answer = ""

    logger.info(
        "Starting assistant interaction for user %i in workspace %s with %d context chunk(s)",
        ctx.user_id, ctx.workspace_id, len(chunks),
    )

    request: dict = {"input": build_input(message, chunks)}

    for round_number in range(config.MAX_TOOL_ROUNDS + 1):
        state: dict = {}
        separator = "\n\n" if answer else ""
        for text in stream_turn(state, **request):
            if not text:
                continue
            text, separator = separator + text, ""
            answer += text
            yield {"type": "delta", "text": text}

        calls = state["calls"]
        if not calls:
            logger.info("Assistant interaction completed after %d tool round(s)", round_number)
            break
        if round_number == config.MAX_TOOL_ROUNDS:
            logger.info("Assistant interaction reached the %d tool round limit", config.MAX_TOOL_ROUNDS)
            break

        logger.info("Executing %d function call(s) in round %d", len(calls), round_number + 1)
        used += [c["name"] for c in calls]
        request = {
            "input": [function_result(ctx, c) for c in calls],
            "previous_interaction_id": state["id"],
        }

    yield {"type": "done", "reply": answer or config.FALLBACK, "tools_used": used}
