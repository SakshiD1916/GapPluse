"""Database initialization helper.

Seeds ONLY the 6 core domain category definitions.
No demo opportunities, fake search results, sample competitors, or fabricated
analyses are automatically created.
"""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Category
from app.services.classification_service import CATEGORY_META


def seed_categories(db: Session) -> None:
    """Create the 6 domain categories if they do not already exist."""
    order = ["healthcare", "education", "agriculture", "technology", "political", "other"]
    for idx, slug in enumerate(order):
        if db.scalar(select(Category).where(Category.slug == slug)):
            continue
        meta = CATEGORY_META[slug]
        db.add(
            Category(
                slug=slug,
                name=meta["name"],
                subtitle=meta["subtitle"],
                is_primary_hub=True,
                display_order=idx,
                discovery_enabled=(slug in ("agriculture", "technology")),
            )
        )
    db.commit()


def seed_demo_data(db: Session) -> None:
    """Deprecated compatibility wrapper — only seeds empty category metadata."""
    seed_categories(db)
