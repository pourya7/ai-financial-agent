"""Chat / analysis endpoint — streams via Vercel AI Data Stream Protocol.

Uses PydanticAI's VercelAIAdapter to translate agent events (tool calls,
text deltas, errors) into the format understood by the Vercel AI SDK's
``useChat`` hook on the frontend.
"""

from __future__ import annotations

from fastapi import APIRouter, Request

from app.agent.analyst import get_analyst_agent
from pydantic_ai.ui.vercel_ai import VercelAIAdapter

router = APIRouter(prefix="/api", tags=["analysis"])


@router.post("/chat")
async def chat(req: Request):
    """Stream a financial analysis response via the Vercel AI Data Stream Protocol.

    The PydanticAI agent executes tool calls (vector search, graph traversal,
    market data, SEC filing fetch) and all events — including tool invocations,
    text deltas, and errors — are streamed to the frontend in real time.
    """
    deps = req.app.state.agent_deps
    agent = get_analyst_agent()

    return await VercelAIAdapter.dispatch_request(
        req,
        agent=agent,
        deps=deps,
    )
