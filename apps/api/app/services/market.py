"""Market data service backed by Yahoo Finance."""

import yfinance as yf


def get_stock_info(ticker: str) -> dict:
    """Fetch current stock information for a given ticker."""
    stock = yf.Ticker(ticker.upper())
    info = stock.info
    return {
        "ticker": ticker.upper(),
        "name": info.get("shortName") or info.get("longName", "N/A"),
        "price": info.get("currentPrice") or info.get("regularMarketPrice"),
        "change_percent": info.get("regularMarketChangePercent"),
        "market_cap": info.get("marketCap"),
        "high_52w": info.get("fiftyTwoWeekHigh"),
        "low_52w": info.get("fiftyTwoWeekLow"),
        "volume": info.get("volume"),
        "pe_ratio": info.get("trailingPE"),
        "sector": info.get("sector"),
    }


def get_stock_news(ticker: str, limit: int = 5) -> list[dict]:
    """Fetch recent news headlines for a stock ticker."""
    stock = yf.Ticker(ticker.upper())
    raw_news = stock.news[:limit] if stock.news else []
    results = []
    for item in raw_news:
        # yfinance >= 0.2.31 nests everything under "content"
        content = item.get("content", item)
        title = content.get("title", "N/A")
        # publisher can be a dict with displayName or a plain string
        provider = content.get("provider") or content.get("publisher") or {}
        if isinstance(provider, dict):
            publisher = provider.get("displayName", "N/A")
        else:
            publisher = str(provider)
        # link: try canonical → clickThrough → top-level link
        link = ""
        for key in ("canonicalUrl", "clickThroughUrl"):
            url_obj = content.get(key)
            if isinstance(url_obj, dict) and url_obj.get("url"):
                link = url_obj["url"]
                break
        if not link:
            link = item.get("link", "")
        results.append({"title": title, "publisher": publisher, "link": link})
    return results
