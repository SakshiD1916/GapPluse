"""Personalized opportunity matching grounded strictly in stored preferences."""

from __future__ import annotations

from app.models import Problem, UserPreference

_INTEREST_TO_CATEGORY: dict[str, set[str]] = {
    "edtech": {"education"},
    "education": {"education"},
    "healthtech": {"healthcare"},
    "healthcare": {"healthcare"},
    "agritech": {"agriculture"},
    "agriculture": {"agriculture"},
    "fintech": {"other", "technology"},
    "saas": {"technology"},
    "civic tech": {"political"},
    "political": {"political"},
    "logistics": {"other", "agriculture", "technology"},
}


def _norm_set(values: list[str] | None) -> list[str]:
    return [v.strip() for v in (values or []) if v and v.strip()]


def score_match(problem: Problem, prefs: UserPreference) -> tuple[int, list[str], list[str], list[str], str]:
    """Return (match_score, matching_interests, matching_skills, matching_tech, explanation)."""
    interests = _norm_set(prefs.interests)
    skills = _norm_set(prefs.skills)
    techs = _norm_set(prefs.preferred_technologies)

    prob_tags = {t.lower() for t in (problem.tags or [])}
    prob_skills = {s.lower() for s in (problem.required_skills or [])}
    prob_tech = {t.lower() for t in (problem.suggested_tech or [])}
    prob_text = f"{problem.title} {problem.summary} {problem.category_label}".lower()

    matching_interests: list[str] = []
    for interest in interests:
        low = interest.lower()
        mapped_cats = _INTEREST_TO_CATEGORY.get(low, set())
        if problem.category_slug in mapped_cats or low in prob_tags or low in prob_text:
            matching_interests.append(interest)

    matching_skills = [s for s in skills if s.lower() in prob_skills or s.lower() in prob_text]
    matching_tech = [t for t in techs if t.lower() in prob_tech or t.lower() in prob_text]

    # Budget overlap bonus
    budget_ok = False
    if problem.estimated_budget_min is not None and problem.estimated_budget_max is not None:
        if problem.estimated_budget_min <= prefs.budget_max and problem.estimated_budget_max >= prefs.budget_min:
            budget_ok = True

    score = len(matching_interests) * 32 + len(matching_skills) * 22 + len(matching_tech) * 14
    if budget_ok:
        score += 12
    if problem.score and problem.score.total_score:
        score += int(problem.score.total_score * 0.1)

    reasons: list[str] = []
    if matching_interests:
        reasons.append(f"matches your interest in {', '.join(matching_interests[:2])}")
    if matching_skills:
        reasons.append(f"fits your {', '.join(matching_skills[:2])} skill(s)")
    if matching_tech:
        reasons.append(f"uses {', '.join(matching_tech[:2])}")
    if budget_ok:
        reasons.append("fits within your target build budget")

    if reasons:
        reason_text = "Recommended because it " + ", and ".join(reasons) + "."
    else:
        reason_text = "No direct preference overlap yet — update your requirements to refine matches."

    return min(100, score), matching_interests, matching_skills, matching_tech, reason_text
