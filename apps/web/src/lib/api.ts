const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

/**
 * Ingest a financial document into the vector store.
 */
export async function ingestDocument(doc: {
  ticker: string;
  filing_type: string;
  fiscal_year: number;
  quarter?: string;
  section_title?: string;
  content: string;
}) {
  const response = await fetch(`${API_BASE_URL}/api/ingest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(doc),
  });

  if (!response.ok) {
    throw new Error(`Ingest failed: ${response.statusText}`);
  }

  return response.json();
}

/**
 * Check backend health and service connectivity.
 */
export async function checkHealth() {
  const response = await fetch(`${API_BASE_URL}/health`);
  return response.json();
}
