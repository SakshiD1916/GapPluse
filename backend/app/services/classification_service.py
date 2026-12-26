"""Classification helpers for categories, thumbnails, priority, and difficulty."""

from __future__ import annotations

import re

CATEGORY_META: dict[str, dict[str, str]] = {
    "healthcare": {
        "name": "Healthcare",
        "subtitle": "Hospital, Clinic Workflows",
        "thumbnail": "thumb-healthcare",
    },
    "education": {
        "name": "Education",
        "subtitle": "Student Tools, LMS, Hostels",
        "thumbnail": "thumb-education",
    },
    "agriculture": {
        "name": "Agriculture",
        "subtitle": "Supply Chain, Irrigation, Storage",
        "thumbnail": "thumb-agriculture",
    },
    "technology": {
        "name": "Technology / Science",
        "subtitle": "AI Tools, Dev Gaps, APIs",
        "thumbnail": "thumb-tech",
    },
    "political": {
        "name": "Political / Civic",
        "subtitle": "Civic Tech, Public Services",
        "thumbnail": "thumb-civic",
    },
    "other": {
        "name": "Other",
        "subtitle": "General Demand, Local Needs",
        "thumbnail": "thumb-tech",
    },
}

_CATEGORY_KEYWORDS: dict[str, list[str]] = {
    "healthcare": ["hospital", "clinic", "patient", "doctor", "medical", "health", "pharmacy", "wait time", "telehealth"],
    "education": ["student", "hostel", "mess bill", "college", "university", "lms", "study", "exam", "school", "campus"],
    "agriculture": ["farm", "farmer", "irrigation", "crop", "soil", "harvest", "agri", "livestock", "tractor", "mandi"],
    "technology": ["api", "software", "developer", "bug", "workflow", "saas", "ai", "automation", "app", "cloud", "github"],
    "political": ["municipal", "civic", "transport", "bus", "government", "public service", "grievance", "policy", "traffic"],
}


def normalize_category_slug(raw: str) -> str:
    val = (raw or "").strip().lower()
    if val in CATEGORY_META:
        return val
    if "health" in val or "med" in val:
        return "healthcare"
    if "edu" in val or "hostel" in val or "campus" in val:
        return "education"
    if "agri" in val or "farm" in val:
        return "agriculture"
    if "tech" in val or "sci" in val or "saas" in val or "dev" in val:
        return "technology"
    if "pol" in val or "civic" in val or "gov" in val:
        return "political"
    return "other"


def classify_text_category(title: str, description: str) -> tuple[str, str]:
    text = f"{title} {description}".lower()
    best_slug = "other"
    best_hits = 0
    for slug, keywords in _CATEGORY_KEYWORDS.items():
        hits = sum(1 for kw in keywords if re.search(rf"\b{re.escape(kw)}", text))
        if hits > best_hits:
            best_hits = hits
            best_slug = slug
    return best_slug, CATEGORY_META[best_slug]["name"]


def pick_thumbnail(category_slug: str, title: str = "") -> str:
    t = title.lower()
    if any(k in t for k in ("hostel", "mess bill", "dorm", "roommate")):
        return "thumb-hostel"
    meta = CATEGORY_META.get(normalize_category_slug(category_slug), CATEGORY_META["other"])
    return meta["thumbnail"]


def infer_priority_and_difficulty(text: str) -> tuple[str, str]:
    lower = (text or "").lower()
    if any(k in lower for k in ("urgent", "critical", "broken", "inaccurate", "wait time", "shortage", "loss", "outage", "severe")):
        priority = "High"
    elif any(k in lower for k in ("frustrating", "hard", "difficult", "slow", "missing", "manual")):
        priority = "Medium"
    else:
        priority = "Low"

    if any(k in lower for k in ("hardware", "iot", "sensor", "regulatory", "clinical", "government integration")):
        difficulty = "Hard"
    elif any(k in lower for k in ("tracker", "calculator", "split", "checklist", "scheduler", "reminder", "dashboard")):
        difficulty = "Easy"
    else:
        difficulty = "Moderate"
    return priority, difficulty
