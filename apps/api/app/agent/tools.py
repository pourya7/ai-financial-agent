"""Agent tools for the Autonomous Financial Analyst.

Each tool receives a RunContext[AgentDeps] as its first argument,
giving access to database clients and the OpenAI client.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING

from openai import AsyncOpenAI
from pydantic_ai import RunContext

if TYPE_CHECKING:
    from app.db.neo4j_client import Neo4jClient
    from app.db.postgres import PostgresClient


@dataclass
class AgentDeps:
    """Dependencies injected into every agent tool call."""

    postgres: PostgresClient
    neo4j: Neo4jClient
    openai_client: AsyncOpenAI
    embedding_model: str = "text-embedding-3-small"


# ── Tool A: search_filings ───────────────────────────────────────────────────


async def search_filings(
    ctx: RunContext[AgentDeps],
    ticker: str,
    query: str,
    year: int | None = None,
) -> str:
    """Semantic search over SEC filings (10-K, 10-Q) stored in the vector database.

    Use this tool to find specific information from financial filings such as
    revenue data, risk factors, management discussion, supply chain details, etc.

    Args:
        ctx: The run context with dependencies.
        ticker: Stock ticker symbol (e.g., "NVDA", "AAPL", "MSFT").
        query: Natural language query describing what to search for.
        year: Optional fiscal year filter.

    Returns:
        Formatted search results with document IDs for citation.
    """
    # Generate embedding for the search query
    response = await ctx.deps.openai_client.embeddings.create(
        model=ctx.deps.embedding_model,
        input=query,
    )
    query_embedding = response.data[0].embedding

    # Hybrid search: vector similarity + metadata filters
    results = await ctx.deps.postgres.search_filings(
        query_embedding=query_embedding,
        ticker=ticker.upper(),
        year=year,
    )

    if not results:
        suffix = f" year={year}" if year else ""
        return f"No filings found for ticker={ticker}{suffix}"

    formatted = []
    for r in results:
        section = r.get("section_title") or "N/A"
        formatted.append(
            f"[Document ID: {r['id']}] "
            f"{r['ticker']} {r['filing_type']} FY{r['fiscal_year']} "
            f"(Section: {section}, Similarity: {r['similarity']:.3f})\n"
            f"{r['content']}"
        )

    return "\n\n---\n\n".join(formatted)


# ── Tool B: graph_traversal ──────────────────────────────────────────────────


async def graph_traversal(
    ctx: RunContext[AgentDeps],
    cypher_query: str,
    reasoning: str,
) -> str:
    """Query the Neo4j knowledge graph for entity relationships using Cypher.

    Use this to discover relationships between companies, people, suppliers,
    and risk factors. Supports multi-hop traversals like
    "Supplier -> Company -> Board Member".

    Available node labels: Company, Person, Supplier, RiskFactor
    Available relationships: SUPPLIES, BOARD_MEMBER_OF, CITES_RISK

    Args:
        ctx: The run context with dependencies.
        cypher_query: A read-only Cypher query (MATCH only, no writes).
        reasoning: Explanation of why this query is being executed.

    Returns:
        Query results as formatted text.
    """
    # Safety: block write operations
    query_upper = cypher_query.strip().upper()
    write_keywords = ["CREATE", "DELETE", "SET ", "REMOVE", "MERGE", "DROP", "DETACH"]
    if any(kw in query_upper for kw in write_keywords):
        return "Error: Only read-only Cypher queries (MATCH) are permitted."

    try:
        results = await ctx.deps.neo4j.execute_read(cypher_query)
        if not results:
            return f"No results found. Reasoning: {reasoning}"
        return f"Query results ({len(results)} records):\n{results}"
    except Exception as e:
        return f"Graph query error: {e}"


# ── Tool C: get_market_data ──────────────────────────────────────────────────


async def get_market_data(
    ctx: RunContext[AgentDeps],
    ticker: str,
    include_news: bool = False,
) -> str:
    """Fetch real-time market data for a stock ticker.

    Returns current price, price change, market cap, and optionally recent news.

    Args:
        ctx: The run context with dependencies.
        ticker: Stock ticker symbol (e.g., "NVDA").
        include_news: Whether to include recent news headlines.

    Returns:
        Formatted market data summary.
    """
    try:
        from app.services.market import get_stock_info, get_stock_news

        info = get_stock_info(ticker)

        parts = [
            f"Ticker: {info['ticker']}",
            f"Name: {info['name']}",
        ]

        if info["price"] is not None:
            parts.append(f"Price: ${info['price']}")
        if info["change_percent"] is not None:
            parts.append(f"Change: {info['change_percent']:.2f}%")
        if info["market_cap"] is not None:
            parts.append(f"Market Cap: ${info['market_cap']:,.0f}")
        if info["pe_ratio"] is not None:
            parts.append(f"P/E Ratio: {info['pe_ratio']:.1f}")
        if info["high_52w"] is not None:
            parts.append(f"52W High: ${info['high_52w']}")
        if info["low_52w"] is not None:
            parts.append(f"52W Low: ${info['low_52w']}")

        if include_news:
            news = get_stock_news(ticker)
            if news:
                parts.append("\nRecent News:")
                for item in news:
                    parts.append(f"  - {item['title']} ({item['publisher']})")

        return "\n".join(parts)
    except Exception as e:
        return f"Error fetching market data for {ticker}: {e}"


# ── Tool D: fetch_sec_filings ────────────────────────────────────────────────


async def fetch_sec_filings(
    ctx: RunContext[AgentDeps],
    ticker: str,
    start_year: int = 2022,
    end_year: int = 2025,
) -> str:
    """Download and ingest SEC 10-K filings for a company from EDGAR.

    Use this tool ONLY when search_filings returns no results for a ticker.
    It fetches filings from SEC EDGAR, processes them, generates embeddings,
    stores them in the vector database, and extracts entities into the
    knowledge graph. This is a slow operation (30-120 seconds).

    After this tool completes successfully, use search_filings again to
    query the now-available data.

    Args:
        ctx: The run context with dependencies.
        ticker: Stock ticker symbol (e.g., "AAPL", "NVDA", "MSFT").
        start_year: Start of fiscal year range to download (default 2022).
        end_year: End of fiscal year range to download (default 2025).

    Returns:
        Summary of ingestion results (filings downloaded, chunks stored, entities extracted).
    """
    from app.services.sec_ingest import fetch_and_ingest_filing, has_filing_data

    # Guard: skip if data already exists
    if ctx.deps.postgres:
        already_exists = await has_filing_data(ctx.deps.postgres, ticker)
        if already_exists:
            return (
                f"Filings for {ticker.upper()} already exist in the database. "
                f"Use search_filings to query them instead."
            )

    try:
        results = await fetch_and_ingest_filing(
            ticker=ticker,
            postgres=ctx.deps.postgres,
            neo4j=ctx.deps.neo4j,
            openai_client=ctx.deps.openai_client,
            embedding_model=ctx.deps.embedding_model,
            start_year=start_year,
            end_year=end_year,
        )

        if results["filings_downloaded"] == 0:
            return (
                f"No 10-K filings found on SEC EDGAR for ticker '{ticker}' "
                f"in the range {start_year}-{end_year}. "
                f"Verify the ticker symbol is correct."
            )

        return (
            f"Successfully ingested {ticker.upper()} filings:\n"
            f"  - Filings downloaded: {results['filings_downloaded']}\n"
            f"  - Text chunks stored: {results['chunks_stored']}\n"
            f"  - Knowledge graph entities: {results['entities_extracted']}\n\n"
            f"You can now use search_filings and graph_traversal to query this data."
        )
    except Exception as e:
        return f"Error fetching SEC filings for {ticker}: {e}"


# ── Tool E: render_chart ─────────────────────────────────────────────────────


async def render_chart(
    ctx: RunContext[AgentDeps],
    chart_type: str,
    title: str,
    x_label: str,
    y_label: str,
    data: list[dict[str, object]],
    series: list[str],
) -> str:
    """Render an interactive chart in the chat interface.

    Use this tool when presenting numerical data that benefits from
    visualisation — e.g. revenue over time, segment breakdowns, price
    comparisons, or any tabular figures you have gathered from other tools.

    The chart is rendered on the frontend; this tool simply validates and
    confirms the chart specification.

    Args:
        ctx: The run context with dependencies.
        chart_type: One of "bar", "line", "area".
        title: Short descriptive chart title.
        x_label: Label for the x-axis (the key used in each data row).
        y_label: Label for the y-axis (unit or description).
        data: List of data points. Each dict MUST contain the x_label key
              plus one entry per series name. Example for a "Revenue" series
              with x_label="Year":
              [{"Year": "2022", "Revenue": 394}, {"Year": "2023", "Revenue": 383}]
        series: List of series/metric names that appear in each data dict
                (e.g. ["Revenue"] or ["Revenue", "Net Income"]).

    Returns:
        Confirmation message.
    """
    allowed = {"bar", "line", "area"}
    if chart_type not in allowed:
        return f"Invalid chart_type '{chart_type}'. Use one of: {', '.join(allowed)}."

    if not data:
        return "No data provided — cannot render an empty chart."

    return (
        f"Chart rendered: '{title}' ({chart_type}) with {len(data)} data points "
        f"and {len(series)} series ({', '.join(series)}). "
        f"The chart is now visible to the user. "
        f"Do NOT repeat the data points, values, or series in your text response. "
        f"Instead, provide only a brief insight or analysis that adds context "
        f"beyond what the chart already shows."
    )


# ── Tool F: show_stock_price ─────────────────────────────────────────────────


async def show_stock_price(
    ctx: RunContext[AgentDeps],
    ticker: str,
) -> str:
    """Display a compact stock price card in the chat for a given ticker.

    Shows current price, daily change, market cap, P/E ratio,
    52-week range, and volume. The card is rendered by the frontend.

    Args:
        ctx: The run context with dependencies.
        ticker: Stock ticker symbol (e.g., "AAPL", "MSFT", "NVDA").

    Returns:
        JSON-encoded stock data for frontend rendering.
    """
    import json

    try:
        from app.services.market import get_stock_info

        info = get_stock_info(ticker)
        return json.dumps({"__card__": "stock_price", "__instruction__": "The stock card is now visible to the user showing price, change, market cap, P/E, 52W range, and volume. Do NOT repeat any of these values in your text response. Only add brief commentary or context.", **info})
    except Exception as e:
        return f"Error fetching stock data for {ticker}: {e}"


# ── Tool G: show_stock_news ──────────────────────────────────────────────────


async def show_stock_news(
    ctx: RunContext[AgentDeps],
    ticker: str,
    limit: int = 5,
) -> str:
    """Display a news feed card in the chat for a given ticker.

    Shows recent headlines with publisher information. The card is
    rendered by the frontend.

    Args:
        ctx: The run context with dependencies.
        ticker: Stock ticker symbol (e.g., "AAPL", "MSFT").
        limit: Max number of headlines to display (default 5).

    Returns:
        JSON-encoded news data for frontend rendering.
    """
    import json

    try:
        from app.services.market import get_stock_news

        news = get_stock_news(ticker, limit=limit)
        return json.dumps({
            "__card__": "stock_news",
            "__instruction__": "The news card is now visible to the user showing all headlines with links. Do NOT repeat the headlines, publishers, or links in your text response. Only add brief commentary or context.",
            "ticker": ticker.upper(),
            "articles": news,
        })
    except Exception as e:
        return f"Error fetching news for {ticker}: {e}"
