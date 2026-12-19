"""Alembic environment. The app passes its own database connection in (see run_migrations in main.py),
so migrations always run against the same database the API uses."""

from alembic import context

from main import Base, engine

config = context.config


def run() -> None:
    connection = config.attributes.get("connection")
    if connection is not None:  # called from the app at startup
        context.configure(connection=connection, target_metadata=Base.metadata)
        with context.begin_transaction():
            context.run_migrations()
    else:  # called from the `alembic` command line
        with engine.connect() as conn:
            context.configure(connection=conn, target_metadata=Base.metadata)
            with context.begin_transaction():
                context.run_migrations()


run()
