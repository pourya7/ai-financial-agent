from __future__ import annotations

from typing import Optional, Union

from pydantic import BaseModel, Field


# ── Agent Tool Input Models ──────────────────────────────────────────────────


class SearchFilingsArgs(BaseModel):
    ticker: str = Field(..., description="The stock ticker (e.g., AAPL)")
    query: str = Field(
        ..., description="Semantic query (e.g., 'revenue growth factors')"
    )
    year: Optional[int] = Field(None, description="Filter by fiscal year")


class GraphTraversalArgs(BaseModel):
    cypher_query: str = Field(..., description="Read-only Cypher query to execute")
    reasoning: str = Field(
        ..., description="Why you are running this specific query"
    )


class MarketDataArgs(BaseModel):
    ticker: str
    include_news: bool = False


# ── Agent Structured Output ──────────────────────────────────────────────────


class Metric(BaseModel):
    label: str
    value: str
    source: str


class Insight(BaseModel):
    finding: str
    confidence: str = Field(..., description="high, medium, or low")
    source: str


class AnalystOutput(BaseModel):
    summary: str
    data_points: list[Union[Metric, Insight]]
    citations: list[int]
    follow_up_questions: list[str]


# ── API Request / Response Models ────────────────────────────────────────────


class ChatMessage(BaseModel):
    role: str = "user"
    content: str


class ChatRequest(BaseModel):
    messages: list[ChatMessage]


class IngestRequest(BaseModel):
    ticker: str
    filing_type: str = "10-K"
    fiscal_year: int
    quarter: Optional[str] = None
    section_title: Optional[str] = None
    content: str


class IngestResponse(BaseModel):
    status: str
    chunks_created: int
    document_ids: list[int]


class HealthResponse(BaseModel):
    status: str
    version: str
    services: dict[str, str]
