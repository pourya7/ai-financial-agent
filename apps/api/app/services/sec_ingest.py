"""SEC EDGAR filing fetcher and processor.

Downloads 10-K filings from SEC EDGAR, converts HTML to markdown,
chunks the text, generates embeddings, and stores in pgvector.
Also extracts entities and relationships into the Neo4j knowledge graph.
"""

from __future__ import annotations

import logging
import os
import re
import shutil
import tempfile
from pathlib import Path

from bs4 import BeautifulSoup
from markitdown import MarkItDown
from openai import AsyncOpenAI
from sec_edgar_downloader import Downloader

from app.db.neo4j_client import Neo4jClient
from app.db.postgres import PostgresClient

logger = logging.getLogger(__name__)

SEC_DOWNLOADER_COMPANY = "FinancialAnalystRAG"
SEC_DOWNLOADER_EMAIL = "rag-agent@example.com"

# ── Text processing helpers ─────────────────────────────────────────────────


def _clean_html(html: str) -> str:
    """Strip XBRL headers, <head> tags, and other noise from SEC HTML."""
    soup = BeautifulSoup(html, "html.parser")
    for tag in soup.find_all("ix:header"):
        tag.decompose()
    for tag in soup.find_all("head"):
        tag.decompose()
    return str(soup)


def _html_to_markdown(html_content: str, tmp_dir: str) -> str:
    """Convert cleaned HTML to markdown using MarkItDown."""
    tmp_path = os.path.join(tmp_dir, "filing.html")
    with open(tmp_path, "w", encoding="utf-8") as f:
        f.write(html_content)
    md = MarkItDown()
    result = md.convert(tmp_path)
    return result.text_content


def _extract_fiscal_year(text: str, accession: str) -> int:
    """Best-effort extraction of fiscal year from filing text or accession."""
    # Try "FISCAL YEAR ENDED" patterns
    patterns = [
        r"fiscal\s+year\s+end(?:ed|ing)\s+\w+\s+\d{1,2},?\s+(\d{4})",
        r"for\s+the\s+year\s+ended\s+\w+\s+\d{1,2},?\s+(\d{4})",
        r"annual\s+report.*?(\d{4})",
        r"10-K.*?(\d{4})",
    ]
    for pat in patterns:
        m = re.search(pat, text[:5000], re.IGNORECASE)
        if m:
            year = int(m.group(1))
            if 2000 <= year <= 2030:
                return year

    # Fallback: parse from accession number (format: CIK-YY-NNNNNN)
    m = re.search(r"-(\d{2})-", accession)
    if m:
        yy = int(m.group(1))
        return 2000 + yy if yy < 50 else 1900 + yy

    return 2024  # last resort


def _detect_section(chunk: str) -> str | None:
    """Try to identify which SEC filing section a chunk belongs to."""
    section_patterns = [
        (r"Item\s+1A[\.\s]+Risk\s+Factors", "Item 1A. Risk Factors"),
        (r"Item\s+1[\.\s]+Business", "Item 1. Business"),
        (r"Item\s+7A", "Item 7A. Quantitative and Qualitative Disclosures"),
        (r"Item\s+7[\.\s]+Management", "Item 7. MD&A"),
        (r"Item\s+8[\.\s]+Financial\s+Statements", "Item 8. Financial Statements"),
        (r"Item\s+2[\.\s]+Properties", "Item 2. Properties"),
        (r"Item\s+6[\.\s]+Selected\s+Financial", "Item 6. Selected Financial Data"),
    ]
    for pattern, label in section_patterns:
        if re.search(pattern, chunk[:500], re.IGNORECASE):
            return label
    return None


def chunk_text(text: str, chunk_size: int = 1500, overlap: int = 200) -> list[str]:
    """Split text into overlapping chunks, breaking at paragraph boundaries."""
    paragraphs = text.split("\n\n")
    chunks: list[str] = []
    current = ""

    for para in paragraphs:
        if len(current) + len(para) + 2 > chunk_size and current:
            chunks.append(current.strip())
            # Keep overlap from the end of the previous chunk
            current = current[-overlap:] + "\n\n" + para if overlap else para
        else:
            current = current + "\n\n" + para if current else para

    if current.strip():
        chunks.append(current.strip())

    # Filter out very short chunks (noise)
    return [c for c in chunks if len(c) > 100]


# ── Core pipeline ────────────────────────────────────────────────────────────


async def fetch_and_ingest_filing(
    ticker: str,
    postgres: PostgresClient,
    neo4j: Neo4jClient | None,
    openai_client: AsyncOpenAI,
    embedding_model: str = "text-embedding-3-small",
    filing_type: str = "10-K",
    start_year: int = 2022,
    end_year: int = 2025,
) -> dict:
    """Download SEC filings, process, embed, and store in both databases.

    Returns a summary dict with counts of chunks and entities created.
    """
    tmp_dir = tempfile.mkdtemp(prefix="sec_filings_")
    results = {
        "ticker": ticker.upper(),
        "filings_downloaded": 0,
        "chunks_stored": 0,
        "entities_extracted": 0,
    }

    try:
        # ── 1. Download from SEC EDGAR ───────────────────────────────────
        logger.info("Downloading %s %s filings (%d-%d)...", ticker, filing_type, start_year, end_year)
        dl = Downloader(SEC_DOWNLOADER_COMPANY, SEC_DOWNLOADER_EMAIL, tmp_dir)
        dl.get(
            filing_type,
            ticker.upper(),
            after=f"{start_year - 1}-01-01",
            before=f"{end_year + 1}-12-31",
            download_details=True,
        )

        # ── 2. Find downloaded HTML files ────────────────────────────────
        filing_glob = f"sec-edgar-filings/{ticker.upper()}/{filing_type}/*/primary-document.html"
        html_files = list(Path(tmp_dir).glob(filing_glob))

        if not html_files:
            # Try alternate patterns
            html_files = list(Path(tmp_dir).glob(
                f"sec-edgar-filings/{ticker.upper()}/{filing_type}/*/*.htm*"
            ))

        logger.info("Found %d filing documents for %s", len(html_files), ticker)
        results["filings_downloaded"] = len(html_files)

        if not html_files:
            return results

        # ── 3. Process each filing ───────────────────────────────────────
        for html_path in html_files:
            accession = html_path.parent.name
            try:
                html_content = html_path.read_text(encoding="utf-8")
                cleaned = _clean_html(html_content)
                markdown = _html_to_markdown(cleaned, tmp_dir)

                if len(markdown) < 200:
                    logger.warning("Skipping near-empty filing: %s", accession)
                    continue

                fiscal_year = _extract_fiscal_year(markdown, accession)

                # Chunk
                chunks = chunk_text(markdown)
                if not chunks:
                    continue

                # Embed in batches (OpenAI allows up to ~2048 inputs)
                batch_size = 100
                all_embeddings: list[list[float]] = []
                for i in range(0, len(chunks), batch_size):
                    batch = chunks[i : i + batch_size]
                    emb_response = await openai_client.embeddings.create(
                        model=embedding_model, input=batch
                    )
                    all_embeddings.extend([d.embedding for d in emb_response.data])

                # Store in pgvector
                for idx, (chunk, embedding) in enumerate(zip(chunks, all_embeddings)):
                    section = _detect_section(chunk)
                    await postgres.insert_document(
                        ticker=ticker.upper(),
                        filing_type=filing_type,
                        fiscal_year=fiscal_year,
                        chunk_index=idx,
                        content=chunk,
                        embedding=embedding,
                        section_title=section,
                    )
                    results["chunks_stored"] += 1

                # ── 4. Extract entities into Neo4j ───────────────────────
                if neo4j:
                    entity_count = await _extract_entities(
                        ticker=ticker.upper(),
                        filing_text=markdown[:15000],  # First ~15k chars for extraction
                        fiscal_year=fiscal_year,
                        neo4j=neo4j,
                        openai_client=openai_client,
                    )
                    results["entities_extracted"] += entity_count

                logger.info(
                    "Processed %s %s FY%d: %d chunks",
                    ticker, filing_type, fiscal_year, len(chunks),
                )

            except Exception as e:
                logger.error("Error processing filing %s: %s", accession, e)
                continue

    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)

    return results


# ── Entity extraction (LLM-based) ───────────────────────────────────────────

EXTRACTION_PROMPT = """\
You are a financial data extraction system. Analyze the following excerpt from \
a {filing_type} filing for {ticker} (fiscal year {fiscal_year}).

Extract the following entities and relationships. Return ONLY valid JSON \
with no extra text.

{{
  "company": {{
    "ticker": "{ticker}",
    "name": "<full legal name>",
    "sector": "<sector>"
  }},
  "suppliers": [
    {{"name": "<supplier name>", "region": "<region or Unknown>"}}
  ],
  "key_people": [
    {{"name": "<full name>", "role": "<role e.g. CEO, CFO, Board Member>"}}
  ],
  "risk_factors": [
    {{"category": "<risk category>", "severity": "<high|medium|low>"}}
  ]
}}

Rules:
- Only extract entities explicitly mentioned in the text.
- If a category has no entities, use an empty array.
- For suppliers, include major manufacturing partners, foundries, and key vendors.
- For risk factors, extract the top 5 most significant.

Filing text:
{text}
"""


async def _extract_entities(
    ticker: str,
    filing_text: str,
    fiscal_year: int,
    neo4j: Neo4jClient,
    openai_client: AsyncOpenAI,
) -> int:
    """Use an LLM to extract entities from filing text and store in Neo4j."""
    import json

    prompt = EXTRACTION_PROMPT.format(
        ticker=ticker,
        filing_type="10-K",
        fiscal_year=fiscal_year,
        text=filing_text[:12000],  # Token budget guard
    )

    try:
        from app.config import settings

        response = await openai_client.chat.completions.create(
            model=settings.openai_model,
            messages=[{"role": "user", "content": prompt}],
            temperature=0,
            response_format={"type": "json_object"},
        )
        content = response.choices[0].message.content
        data = json.loads(content)
    except Exception as e:
        logger.error("Entity extraction LLM call failed: %s", e)
        return 0

    entity_count = 0

    # ── Company node ─────────────────────────────────────────────────────
    company = data.get("company", {})
    if company.get("ticker"):
        await neo4j.execute_write(
            """
            MERGE (c:Company {ticker: $ticker})
            SET c.name = $name, c.sector = $sector
            """,
            {
                "ticker": company["ticker"],
                "name": company.get("name", ticker),
                "sector": company.get("sector", "Unknown"),
            },
        )
        entity_count += 1

    # ── Supplier nodes + relationships ───────────────────────────────────
    for sup in data.get("suppliers", []):
        if not sup.get("name"):
            continue
        await neo4j.execute_write(
            """
            MERGE (s:Supplier {name: $name})
            SET s.region = $region
            WITH s
            MATCH (c:Company {ticker: $ticker})
            MERGE (s)-[:SUPPLIES]->(c)
            """,
            {
                "name": sup["name"],
                "region": sup.get("region", "Unknown"),
                "ticker": ticker,
            },
        )
        entity_count += 1

    # ── Person nodes + relationships ─────────────────────────────────────
    for person in data.get("key_people", []):
        if not person.get("name"):
            continue
        await neo4j.execute_write(
            """
            MERGE (p:Person {name: $name})
            SET p.role = $role
            WITH p
            MATCH (c:Company {ticker: $ticker})
            MERGE (p)-[:BOARD_MEMBER_OF]->(c)
            """,
            {
                "name": person["name"],
                "role": person.get("role", "Unknown"),
                "ticker": ticker,
            },
        )
        entity_count += 1

    # ── Risk factor nodes + relationships ────────────────────────────────
    for risk in data.get("risk_factors", []):
        if not risk.get("category"):
            continue
        await neo4j.execute_write(
            """
            MERGE (r:RiskFactor {category: $category})
            SET r.severity = $severity
            WITH r
            MATCH (c:Company {ticker: $ticker})
            MERGE (c)-[:CITES_RISK]->(r)
            """,
            {
                "category": risk["category"],
                "severity": risk.get("severity", "medium"),
                "ticker": ticker,
            },
        )
        entity_count += 1

    logger.info("Extracted %d entities for %s FY%d", entity_count, ticker, fiscal_year)
    return entity_count


# ── Quick check: is data available? ──────────────────────────────────────────


async def has_filing_data(postgres: PostgresClient, ticker: str) -> bool:
    """Check whether the vector store has any filings for a given ticker."""
    query = "SELECT COUNT(*) as cnt FROM financial_docs WHERE ticker = $1"
    async with postgres.pool.acquire() as conn:
        row = await conn.fetchrow(query, ticker.upper())
        return row["cnt"] > 0
