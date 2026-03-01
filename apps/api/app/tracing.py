"""OpenTelemetry tracing configuration for Arize Phoenix.

Uses the official ``arize-phoenix-otel`` SDK which:
  - configures the OTLP exporter pointed at Phoenix
  - auto-discovers installed ``openinference-instrumentation-*`` packages
  - sets up span processors in the correct order

Phoenix UI: http://localhost:6006
"""


def setup_tracing() -> None:
    """Initialise tracing with Phoenix via ``phoenix.otel.register()``.

    The ``auto_instrument=True`` flag automatically activates every
    ``openinference-instrumentation-*`` package that is installed
    (OpenAI, PydanticAI, etc.) — no manual instrumentor calls needed.
    """
    try:
        from phoenix.otel import register

        # register() reads PHOENIX_COLLECTOR_ENDPOINT from env (set by
        # load_dotenv in config.py) so we only need to pass project_name.
        # Explicitly pass protocol="grpc" to use port 4317.
        register(
            project_name="financial-analyst",
            protocol="grpc",
            auto_instrument=True,
        )
    except ImportError as exc:
        import logging

        logging.getLogger(__name__).warning(
            "Phoenix OTEL packages not installed — tracing disabled: %s", exc
        )
    except Exception as e:
        import logging

        logging.getLogger(__name__).warning("Failed to initialise tracing: %s", e)
