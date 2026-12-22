from pydantic import BaseModel, Field

class Context(BaseModel):
    user_id: int
    workspace_id: int | None = None
    cookie_header: str | None = None

class ChatMessage(BaseModel):
    sender: str
    text: str

class ChatRequest(BaseModel):
    user_id: int
    workspace_id: int | None = None
    message: str = Field(min_length=1, max_length=4000)
