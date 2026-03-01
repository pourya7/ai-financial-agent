"""Document ingestion endpoint — chunks text, generates embeddings, stores in pgvector."""

from __future__ import annotations

from fastapi import APIRouter, Request

from app.models.schemas import IngestRequest, IngestResponse

router = APIRouter(prefix="/api", tags=["ingest"])


def chunk_text(text: str, chunk_size: int = 1000, overlap: int = 200) -> list[str]:
    """Split text into overlapping chunks for embedding."""
    chunks: list[str] = []
    start = 0
    while start < len(text):
        end = min(start + chunk_size, len(text))
        chunks.append(text[start:end])
        if end >= len(text):
            break
        start = end - overlap
    return chunks


@router.post("/ingest", response_model=IngestResponse)
async def ingest_document(request: IngestRequest, req: Request):
    """Ingest a financial document into the vector store.

    1. Splits the content into overlapping chunks.
    2. Generates embeddings via OpenAI in a single batch call.
    3. Stores each chunk + embedding in PostgreSQL (pgvector).
    """
    postgres = req.app.state.postgres
    openai_client = req.app.state.openai_client
    embedding_model = req.app.state.embedding_model

    # 1 — Split
    chunks = chunk_text(request.content)

    # 2 — Embed (batch)
    embedding_response = await openai_client.embeddings.create(
        model=embedding_model,
        input=chunks,
    )

    # 3 — Store
    doc_ids: list[int] = []
    for i, (chunk, emb_data) in enumerate(zip(chunks, embedding_response.data)):
        doc_id = await postgres.insert_document(
            ticker=request.ticker,
            filing_type=request.filing_type,
            fiscal_year=request.fiscal_year,
            chunk_index=i,
            content=chunk,
            embedding=emb_data.embedding,
            quarter=request.quarter,
            section_title=request.section_title,
        )
        doc_ids.append(doc_id)

    return IngestResponse(
        status="success",
        chunks_created=len(doc_ids),
        document_ids=doc_ids,
    )
