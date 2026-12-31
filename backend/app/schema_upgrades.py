"""Small additive schema changes applied at startup on SQLite and PostgreSQL."""

from sqlalchemy import Engine, inspect, text

NEW_COLUMNS = {
    "consents": {
        "template_version_id": "INTEGER REFERENCES consent_template_versions(id)",
        "form_data": "JSON",
    },
}


def add_missing_columns(engine: Engine) -> None:
    for table, columns in NEW_COLUMNS.items():
        existing = {column["name"] for column in inspect(engine).get_columns(table)}
        # Several workers may start at once; only PostgreSQL can guard against it.
        guard = "IF NOT EXISTS " if engine.dialect.name == "postgresql" else ""
        with engine.begin() as conn:
            for name, definition in columns.items():
                if name not in existing:
                    conn.execute(
                        text(f"ALTER TABLE {table} ADD COLUMN {guard}{name} {definition}")
                    )
