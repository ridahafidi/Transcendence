import logging

import httpx

from .config import EXPRESS_INTERNAL_URL
from .models import Context

logger = logging.getLogger(__name__)

backend = httpx.Client(base_url=EXPRESS_INTERNAL_URL, timeout=10)

def _auth_headers(ctx: Context) -> dict[str, str]:
    if ctx.cookie_header:
        return {"Cookie": ctx.cookie_header}
    return {}

def list_workspaces(ctx: Context, _args: dict) -> dict:
    response = backend.get(
        "/api/v1/workspaces",
        headers=_auth_headers(ctx),
        params={"page": 1, "limit": 50},
    )
    response.raise_for_status()
    result = response.json()["data"]
    return {
        "total": result["pagination"]["total"],
        "workspaces": [
            {"id": workspace["id"], "name": workspace["name"]}
            for workspace in result["workspaces"]
        ],
    }

def create_workspace(ctx: Context, args: dict) -> dict:
    payload = {"name": args["name"]}
    if "description" in args:
        payload["description"] = args["description"]
    response = backend.post(
        "/api/v1/workspaces",
        headers=_auth_headers(ctx),
        json=payload,
        timeout=10.0,
    )
    response.raise_for_status()
    return response.json()


def create_task(ctx: Context,  args: dict) -> dict:
    if ctx.workspace_id is None:
        raise ValueError("A workspace is required to create a task")
    response = backend.post(
        f"/api/v1/workspaces/{ctx.workspace_id}/tasks",
        headers=_auth_headers(ctx),
        json=args,
        timeout=10.0,
    )
    response.raise_for_status()
    return response.json()


HANDLERS = {
    "list_workspaces": list_workspaces,
    "create_workspace": create_workspace,
    "create_task": create_task,
}

TOOLS = [
    {
        "type": "function",
        "name": "list_workspaces",
        "description": "Check which workspaces the authenticated user belongs to.",
        "parameters": {
            "type": "object",
            "properties": {},
        },
    },
    {
        "type": "function",
        "name": "create_workspace",
        "description": "Create a workspace for the authenticated user.",
        "parameters": {
            "type": "object",
            "properties": {
                "name": {"type": "string", "description": "Name of the workspace"},
                "description": {
                    "type": "string",
                    "description": "What the workspace is about",
                },
            },
            "required": ["name"],
        },
    },
    {
        "type": "function",
        "name": "create_task",
        "description": "Create a task in the current workspace.",
        "parameters": {
            "type": "object",
            "properties": {
                "title": {"type": "string", "description": "Task title"},
                "description": {
                    "type": "string",
                    "description": "Task details or checklist",
                },
                "status": {
                    "type": "string",
                    "enum": ["TODO", "IN_PROGRESS", "DONE"],
                },
                "priority": {
                    "type": "string",
                    "enum": ["LOW", "MEDIUM", "HIGH", "URGENT"],
                },
                "assigneeId": {
                    "type": "string",
                    "description": "ID of a member of the current workspace",
                },
                "dueDate": {
                    "type": "string",
                    "description": "Due date in ISO 8601 format with a timezone",
                },
            },
            "required": ["title"],
        },
    },
]


def run(ctx: Context, name: str, args: dict) -> dict:
    handler = HANDLERS.get(name)
    if handler is None:
        return {"error": f"Unknown tool: {name}"}
    try:
        return handler(ctx, args)
    except Exception as exc:
        logger.exception("Tool %s failed", name)
        return {"error": str(exc)}
