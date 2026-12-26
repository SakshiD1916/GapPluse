"""URL, title normalization, and similarity-based problem deduplication."""

from __future__ import annotations

import re
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Problem, Source

_STOPWORDS = {
    "the", "a", "an", "and", "or", "for", "of", "to", "in", "on", "with", "is", "are",
    "was", "were", "be", "by", "at", "from", "as", "it", "this", "that", "how", "need",
    "better", "way", "people", "users", "problem", "problems", "issue", "issues",
}


def normalize_title(title: str) -> str:
    cleaned = re.sub(r"[^a-z0-9\s]", " ", (title or "").lower())
    tokens = [t for t in cleaned.split() if len(t) > 1]
    return " ".join(tokens)[:250]


def title_tokens(title: str) -> set[str]:
    norm = normalize_title(title)
    return {t for t in norm.split() if t not in _STOPWORDS and len(t) > 2}


def jaccard_similarity(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    inter = len(a & b)
    union = len(a | b)
    return inter / union if union else 0.0


def find_duplicate_problem(
    db: Session,
    *,
    title: str,
    category_slug: str,
    source_url: Optional[str] = None,
    similarity_threshold: float = 0.62,
) -> Optional[Problem]:
    """Detect whether an incoming problem matches an existing opportunity.

    Checks:
    1. Exact source URL already linked.
    2. Exact normalized title in the same category.
    3. Token Jaccard similarity above threshold inside the same category.
    """
    if source_url:
        existing_src = db.scalar(select(Source).where(Source.url == source_url.strip()))
        if existing_src and existing_src.problem_links:
            return existing_src.problem_links[0].problem

    norm = normalize_title(title)
    if not norm:
        return None

    exact = db.scalar(
        select(Problem).where(
            Problem.category_slug == category_slug,
            Problem.normalized_title == norm,
        )
    )
    if exact:
        return exact

    incoming_tokens = title_tokens(title)
    if len(incoming_tokens) < 2:
        return None

    candidates = db.scalars(
        select(Problem).where(Problem.category_slug == category_slug).limit(200)
    ).all()
    best_match: Optional[Problem] = None
    best_sim = 0.0
    for cand in candidates:
        sim = jaccard_similarity(incoming_tokens, title_tokens(cand.title))
        if sim >= similarity_threshold and sim > best_sim:
            best_sim = sim
            best_match = cand
    return best_match
