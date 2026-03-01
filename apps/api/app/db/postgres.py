from pathlib import Path

import asyncpg
from pgvector.asyncpg import register_vector


class PostgresClient:
    """Async PostgreSQL client with pgvector support for hybrid search."""

    def __init__(self, database_url: str):
        self.database_url = database_url
        self.pool: asyncpg.Pool | None = None

    async def connect(self):
        # 1. Create a temporary pool to install the pgvector extension
        #    (register_vector will fail if the extension doesn't exist yet).
        boot_pool = await asyncpg.create_pool(
            self.database_url, min_size=1, max_size=2
        )
        async with boot_pool.acquire() as conn:
            await conn.execute("CREATE EXTENSION IF NOT EXISTS vector")
        await boot_pool.close()

        # 2. Now create the real pool with the vector type registered.
        self.pool = await asyncpg.create_pool(
            self.database_url,
            min_size=2,
            max_size=10,
            init=register_vector,
        )

    async def disconnect(self):
        if self.pool:
            await self.pool.close()

    async def init_schema(self):
        """Execute the init.sql schema file to set up tables and indexes."""
        init_sql_path = Path(__file__).parent / "init.sql"
        sql = init_sql_path.read_text()
        async with self.pool.acquire() as conn:
            await conn.execute(sql)

    async def search_filings(
        self,
        query_embedding: list[float],
        ticker: str | None = None,
        year: int | None = None,
        limit: int = 5,
    ) -> list[dict]:
        """Hybrid search: vector cosine similarity + metadata filters."""
        conditions: list[str] = []
        params: list = [query_embedding, limit]
        idx = 3

        if ticker:
            conditions.append(f"ticker = ${idx}")
            params.append(ticker.upper())
            idx += 1

        if year:
            conditions.append(f"fiscal_year = ${idx}")
            params.append(year)
            idx += 1

        where = "WHERE " + " AND ".join(conditions) if conditions else ""

        query = f"""
            SELECT id, ticker, filing_type, fiscal_year, quarter,
                   section_title, content, chunk_index,
                   1 - (embedding <=> $1::vector) AS similarity
            FROM financial_docs
            {where}
            ORDER BY embedding <=> $1::vector
            LIMIT $2
        """

        async with self.pool.acquire() as conn:
            rows = await conn.fetch(query, *params)
            return [dict(row) for row in rows]

    async def insert_document(
        self,
        ticker: str,
        filing_type: str,
        fiscal_year: int,
        chunk_index: int,
        content: str,
        embedding: list[float],
        quarter: str | None = None,
        section_title: str | None = None,
    ) -> int:
        """Insert a document chunk with its embedding vector."""
        query = """
            INSERT INTO financial_docs
                (ticker, filing_type, fiscal_year, quarter,
                 chunk_index, section_title, content, embedding)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8::vector)
            RETURNING id
        """
        async with self.pool.acquire() as conn:
            row = await conn.fetchrow(
                query,
                ticker.upper(),
                filing_type,
                fiscal_year,
                quarter,
                chunk_index,
                section_title,
                content,
                embedding,
            )
            return row["id"]
