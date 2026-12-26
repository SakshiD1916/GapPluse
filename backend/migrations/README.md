# Supabase database setup

GapPulse uses SQLAlchemy ORM models in `backend/app/models/__init__.py`.
On backend startup, `Base.metadata.create_all(bind=engine)` creates the tables
for the configured database. Therefore, for this version, do **not** run the
old hand-written `supabase_schema.sql`: it used UUID column definitions that
did not match the application's SQLAlchemy model definitions.

## Setup

1. Create a Supabase project.
2. In Supabase Dashboard, open **Connect** and copy the PostgreSQL Transaction
   Pooler connection string. Use the transaction pooler host and port shown by
   your own dashboard (commonly 6543).
3. Put it in `backend/.env` as `DATABASE_URL`, using the SQLAlchemy driver
   prefix `postgresql+psycopg://`.
4. URL-encode special characters in the database password.
5. Start the backend. SQLAlchemy creates missing tables from the application's
   models. Existing SQLite data is **not** copied automatically.

For a production deployment, use a reviewed migration workflow (Alembic) rather
than relying on `create_all`. The backend connects directly to PostgreSQL, so
the database connection must remain backend-only. Never put the database URI,
password, or Supabase secret/service-role key in frontend environment variables.
