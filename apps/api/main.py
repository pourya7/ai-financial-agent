"""Autonomous Financial Analyst — FastAPI application entry point."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from openai import AsyncOpenAI

from app.agent.tools import AgentDeps
from app.config import settings
from app.db.neo4j_client import Neo4jClient
from app.db.postgres import PostgresClient
from app.routers.analysis import router as analysis_router
from app.routers.ingest import router as ingest_router
from app.tracing import setup_tracing

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Connect to databases on startup, disconnect on shutdown."""

    # ── Tracing (Arize Phoenix) ──
    setup_tracing()

    # ── PostgreSQL (pgvector) ──
    postgres: PostgresClient | None = None
    try:
        postgres = PostgresClient(settings.database_url)
        await postgres.connect()
        await postgres.init_schema()
        logger.info("PostgreSQL connected & schema initialised")
    except Exception as e:
        logger.warning("PostgreSQL unavailable: %s", e)

    # ── Neo4j ──
    neo4j: Neo4jClient | None = None
    try:
        neo4j = Neo4jClient(
            settings.neo4j_uri, settings.neo4j_user, settings.neo4j_password
        )
        await neo4j.verify_connectivity()
        await neo4j.init_schema()
        logger.info("Neo4j connected & schema initialised")
    except Exception as e:
        logger.warning("Neo4j unavailable: %s", e)

    # ── OpenAI client ──
    openai_client = AsyncOpenAI(api_key=settings.openai_api_key)

    # ── Expose shared state ──
    app.state.postgres = postgres
    app.state.neo4j = neo4j
    app.state.openai_client = openai_client
    app.state.embedding_model = settings.embedding_model
    app.state.agent_deps = AgentDeps(
        postgres=postgres,
        neo4j=neo4j,
        openai_client=openai_client,
        embedding_model=settings.embedding_model,
    )

    yield

    # ── Shutdown ──
    if postgres:
        await postgres.disconnect()
    if neo4j:
        await neo4j.close()


app = FastAPI(
    title="Autonomous Financial Analyst API",
    version="1.0.0",
    lifespan=lifespan,
)

# ── CORS — allow the Next.js frontend ──
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ──
app.include_router(analysis_router)
app.include_router(ingest_router)


@app.get("/health")
async def health():
    """Health check with service connectivity status."""
    services: dict[str, str] = {}
    services["postgres"] = (
        "connected"
        if app.state.postgres and app.state.postgres.pool
        else "disconnected"
    )
    services["neo4j"] = (
        "connected" if app.state.neo4j else "disconnected"
    )
    return {"status": "ok", "version": "1.0.0", "services": services}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000)