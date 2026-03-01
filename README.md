# Autonomous Financial Analyst

An AI-powered financial analysis agent that performs complex due diligence and real-time market monitoring. Unlike standard RAG systems, it implements a **Hybrid Neuro-Symbolic Architecture** — combining semantic Vector Search (PostgreSQL + pgvector) with deterministic Knowledge Graph reasoning (Neo4j) to answer multi-hop queries such as:

> _"How does a supply chain disruption at a Tier 2 supplier impact Nvidia's Cost of Revenue?"_

The system runs entirely within a Dockerized, **local-first, privacy-preserving** environment with no external orchestration dependencies.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│  Frontend  │  Next.js 16 + Vercel AI SDK (useChat / SSE)        │
└──────────────────────────┬──────────────────────────────────────┘
                           │ POST /api/chat (streaming)
┌──────────────────────────▼──────────────────────────────────────┐
│  Backend   │  FastAPI  →  PydanticAI Agent                       │
└────┬───────────────┬────────────────┬────────────────┬──────────┘
     │               │                │                │
     ▼               ▼                ▼                ▼
 Postgres         Neo4j           YFinance        SEC EDGAR
(pgvector)   (Knowledge Graph)  (Market Data)    (10-K/10-Q)
```

The agent follows a **Thought → Tool Call → Observation** loop:

1. **Vector Tool** — semantic search over SEC filings stored in `pgvector`
2. **Graph Tool** — Cypher queries over the Neo4j knowledge graph for entity relationships (Supplier → Company → RiskFactor)
3. **Market Tool** — real-time stock price and news via Yahoo Finance
4. **Ingest Tool** — on-demand download and ingestion of filings from SEC EDGAR

All LLM calls and tool executions are traced via **Arize Phoenix** (OpenTelemetry).

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16, Vercel AI SDK, Tailwind CSS, Recharts |
| Backend API | FastAPI, Uvicorn (ASGI) |
| Agent Runtime | PydanticAI (type-safe, structured output) |
| Vector DB | PostgreSQL 16 + pgvector (HNSW index) |
| Graph DB | Neo4j 5.18 Community (APOC + GDS plugins) |
| Embeddings | OpenAI `text-embedding-3-small` (1536 dims) |
| LLM | OpenAI (configurable model via `OPENAI_MODEL`) |
| Observability | Arize Phoenix (local, OpenTelemetry/OTLP) |
| Package Manager | `uv` (Python), `pnpm` + Turborepo (Node) |

---

## Project Structure

```
ai-financial-agent/
├── apps/
│   ├── api/                        # FastAPI backend
│   │   ├── main.py                 # Application entry point & lifespan
│   │   ├── pyproject.toml
│   │   └── app/
│   │       ├── config.py           # Settings (pydantic-settings / .env)
│   │       ├── tracing.py          # Arize Phoenix / OTel setup
│   │       ├── agent/
│   │       │   ├── analyst.py      # PydanticAI agent & system prompt
│   │       │   └── tools.py        # Tool implementations + AgentDeps
│   │       ├── db/
│   │       │   ├── postgres.py     # pgvector client & hybrid search
│   │       │   └── neo4j_client.py # Neo4j client & schema init
│   │       ├── routers/
│   │       │   ├── analysis.py     # POST /api/chat (streaming)
│   │       │   └── ingest.py       # POST /api/ingest
│   │       └── services/
│   │           ├── market.py       # YFinance wrapper
│   │           └── sec_ingest.py   # SEC EDGAR downloader & chunker
│   └── web/                        # Next.js frontend
│       └── src/
│           ├── app/                # App Router pages
│           ├── components/
│           │   ├── chat/           # ChatPanel, MessageList, tool-call cards
│           │   └── sidebar/        # History & Insights sidebars
│           ├── hooks/
│           ├── lib/                # API client, conversation persistence
│           └── types/
├── docs/
│   └── Technical Design Document.md
├── docker-compose.yml              # Postgres, Neo4j, Phoenix
├── turbo.json
└── package.json
```

---

## Prerequisites

- **Docker** and **Docker Compose**
- **Python ≥ 3.12** with [`uv`](https://docs.astral.sh/uv/) installed
- **Node.js ≥ 20** with [`pnpm`](https://pnpm.io/) installed
- An **OpenAI API key**

---

## Getting Started

### 1. Clone & configure environment

```bash
git clone <repo-url>
cd ai-financial-agent
```

Create `apps/api/.env` from the template below:

```dotenv
# OpenAI
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini          # or any OpenAI chat model
EMBEDDING_MODEL=text-embedding-3-small

# PostgreSQL (matches docker-compose defaults)
DATABASE_URL=postgresql://admin:password@localhost:5432/vector_db

# Neo4j (matches docker-compose defaults)
NEO4J_URI=bolt://localhost:7687
NEO4J_USER=neo4j
NEO4J_PASSWORD=password

# Arize Phoenix
PHOENIX_COLLECTOR_ENDPOINT=http://localhost:4317
```

### 2. Start infrastructure services

```bash
docker compose up -d
```

This starts:
- **PostgreSQL** (port `5432`) — vector store with pgvector
- **Neo4j** (ports `7474` browser, `7687` bolt) — knowledge graph
- **Arize Phoenix** (port `6006` UI, `4317`/`4318` OTLP) — observability

### 3. Start the API

```bash
cd apps/api
uv sync
uv run uvicorn main:app --reload --port 8000
```

The API will be available at `http://localhost:8000`.  
Interactive docs: `http://localhost:8000/docs`

### 4. Start the frontend

```bash
# From the repo root
pnpm install
pnpm dev
```

The web app will be available at `http://localhost:3000`.

---

## API Endpoints

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/chat` | Streaming chat with the analyst agent (SSE) |
| `POST` | `/api/ingest` | Trigger SEC EDGAR filing ingestion for a ticker |

### Example: Chat request

```bash
curl -X POST http://localhost:8000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"messages": [{"role": "user", "content": "Analyze supply chain risks for NVDA"}]}'
```

### Example: Ingest filings

```bash
curl -X POST http://localhost:8000/api/ingest \
  -H "Content-Type: application/json" \
  -d '{"ticker": "NVDA", "filing_type": "10-K", "limit": 3}'
```

---

## Agent Capabilities

### Tool: `search_filings`
Semantic search over ingested SEC filings (10-K, 10-Q) using pgvector HNSW similarity. Supports optional fiscal year filtering.

### Tool: `graph_traversal`
Executes read-only Cypher queries against the Neo4j knowledge graph. Available node labels and relationships:

```
(Company)-[:SUPPLIES]->(Company)
(Person)-[:BOARD_MEMBER_OF]->(Company)
(Company)-[:CITES_RISK]->(RiskFactor)
```

### Tool: `get_market_data`
Fetches real-time stock prices and recent news headlines via Yahoo Finance.

### Tool: `fetch_sec_filings`
Downloads and ingests filings from SEC EDGAR on-demand, chunking and embedding them into the vector store.

---

## Observability

Open the **Arize Phoenix** UI at `http://localhost:6006` to inspect:

- Every LLM call with full token counts and latency
- Tool inputs and outputs (Cypher queries, vector search results)
- Full agent reasoning traces across multi-step workflows

---

## Data Model

### PostgreSQL — Vector Store

```sql
CREATE TABLE financial_docs (
    id          BIGSERIAL PRIMARY KEY,
    ticker      VARCHAR(10)  NOT NULL,   -- e.g. "NVDA"
    filing_type VARCHAR(20)  NOT NULL,   -- e.g. "10-K"
    fiscal_year INT          NOT NULL,
    quarter     VARCHAR(5),              -- NULL for annual filings
    chunk_index INT          NOT NULL,
    section_title TEXT,
    content     TEXT         NOT NULL,
    embedding   vector(1536)             -- text-embedding-3-small
);

CREATE INDEX ON financial_docs USING hnsw (embedding vector_cosine_ops);
```

### Neo4j — Knowledge Graph

| Node | Key Properties |
|---|---|
| `Company` | `ticker`, `name`, `sector` |
| `Person` | `name`, `role` |
| `Supplier` | `name`, `region` |
| `RiskFactor` | `category`, `severity` |

---

## Development

### Linting & formatting

```bash
# Python (from apps/api/)
uv run ruff check .
uv run ruff format .

# TypeScript (from apps/web/)
pnpm lint
pnpm format
```

### Turborepo tasks

```bash
pnpm build    # Build all packages
pnpm dev      # Start all apps in dev mode
pnpm clean    # Clean all build artifacts
```
