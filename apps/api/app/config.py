from dotenv import load_dotenv
from pydantic_settings import BaseSettings

# Ensure .env values are available as real environment variables
# so that third-party libraries (e.g. PydanticAI / OpenAI SDK)
# that read os.environ directly can see them.
load_dotenv(override=True)


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    # PostgreSQL (pgvector)
    database_url: str = "postgresql://admin:password@localhost:5432/vector_db"

    # Neo4j
    neo4j_uri: str = "bolt://localhost:7687"
    neo4j_user: str = "neo4j"
    neo4j_password: str = "password"

    # OpenAI
    openai_api_key: str = ""
    openai_model: str = "gpt-5-nano"
    embedding_model: str = "text-embedding-3-small"
    embedding_dimensions: int = 1536

    # Arize Phoenix (Observability)
    phoenix_collector_endpoint: str = "http://localhost:4317"

    model_config = {"env_file": ".env", "extra": "ignore"}


settings = Settings()
