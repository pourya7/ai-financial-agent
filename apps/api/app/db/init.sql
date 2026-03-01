-- Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- Financial documents table for semantic search
CREATE TABLE IF NOT EXISTS financial_docs (
    id BIGSERIAL PRIMARY KEY,

    -- Compound Metadata Key
    ticker VARCHAR(10) NOT NULL,
    filing_type VARCHAR(20) NOT NULL,
    fiscal_year INT NOT NULL,
    quarter VARCHAR(5),

    -- Semantic Context
    chunk_index INT NOT NULL,
    section_title TEXT,
    content TEXT NOT NULL,
    embedding vector(1536),

    -- System Metadata
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Vector similarity index (HNSW for performance)
CREATE INDEX IF NOT EXISTS idx_financial_docs_hnsw
    ON financial_docs USING hnsw (embedding vector_cosine_ops);

-- Metadata filter index for hybrid search
CREATE INDEX IF NOT EXISTS idx_finance_filter
    ON financial_docs (ticker, fiscal_year, filing_type);
