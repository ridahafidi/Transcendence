from . import config, tools, rag
from .models import Context
import json, logging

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
    output = tools.run(ctx, call.name, dict(call.arguments or {}))
    return {
        "type": "function_result",
        "name": call.name,
        "call_id": call.id,
        "result": json.dumps(output, default=str),
        "is_error": "error" in output,
    }


def run(ctx: Context, message: str) -> tuple[str, list[str]]:
    chunks = rag.retrieve(ctx, message) if ctx.workspace_id is not None else []
    used: list[str] = []

    logger.info(
        "Starting assistant interaction for user %i in workspace %s with %d context chunk(s)",
        ctx.user_id, ctx.workspace_id, len(chunks),
    )

    interaction = config.client.interactions.create(
        input=build_input(message, chunks),
        model=config.GENERATION_MODEL,
        system_instruction=config.system_instruction(),
        tools=tools.TOOLS,
    )

    for round_number in range(config.MAX_TOOL_ROUNDS):
        calls = [
            step
            for step in (interaction.steps or [])
            if step.type == "function_call"
        ]
        if not calls:
            answer = interaction.output_text or config.FALLBACK
            logger.info("Assistant interaction completed after %d tool round(s)", round_number)
            return answer, used
        logger.info("Executing %d function call(s) in round %d", len(calls), round_number + 1)
        used += [c.name for c in calls]
        results = [function_result(ctx, c) for c in calls]
        interaction = config.client.interactions.create(
            input=results,
            model=config.GENERATION_MODEL,
            system_instruction=config.system_instruction(),
            previous_interaction_id=interaction.id,
            tools=tools.TOOLS,
        )
    answer = interaction.output_text or config.FALLBACK
    logger.info("Assistant interaction reached the %d tool round limit", config.MAX_TOOL_ROUNDS)
    return answer, used
