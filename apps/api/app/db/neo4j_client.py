from neo4j import AsyncGraphDatabase, NotificationDisabledClassification


class Neo4jClient:
    """Async Neo4j client for knowledge graph operations."""

    def __init__(self, uri: str, user: str, password: str):
        self.driver = AsyncGraphDatabase.driver(
            uri,
            auth=(user, password),
            notifications_disabled_classifications=[
                NotificationDisabledClassification.UNRECOGNIZED,
            ],
        )

    async def verify_connectivity(self):
        await self.driver.verify_connectivity()

    async def close(self):
        await self.driver.close()

    async def execute_read(
        self, cypher_query: str, parameters: dict | None = None
    ) -> list[dict]:
        """Execute a read-only Cypher query and return results as dicts."""
        records, _, _ = await self.driver.execute_query(
            cypher_query,
            parameters_=parameters or {},
            routing_="r",
        )
        return [record.data() for record in records]

    async def execute_write(
        self, cypher_query: str, parameters: dict | None = None
    ) -> list[dict]:
        """Execute a write Cypher query and return results as dicts."""
        records, _, _ = await self.driver.execute_query(
            cypher_query,
            parameters_=parameters or {},
        )
        return [record.data() for record in records]

    async def init_schema(self):
        """Create uniqueness constraints for the knowledge graph."""
        constraints = [
            "CREATE CONSTRAINT IF NOT EXISTS FOR (c:Company) REQUIRE c.ticker IS UNIQUE",
            "CREATE CONSTRAINT IF NOT EXISTS FOR (p:Person) REQUIRE p.name IS UNIQUE",
            "CREATE CONSTRAINT IF NOT EXISTS FOR (s:Supplier) REQUIRE s.name IS UNIQUE",
        ]
        for constraint in constraints:
            try:
                await self.driver.execute_query(constraint)
            except Exception:
                pass  # Constraint may already exist
