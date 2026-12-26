"""Transparent 0-100 opportunity scoring service.

Formula: Score = 0.25*E + 0.20*D + 0.20*S + 0.20*G + 0.15*F
- E: Evidence strength (independent verified sources, citations)
- D: Demand signals (repeated complaints, willingness to pay, demand tier)
- S: Problem severity (priority / pain level)
- G: Market gap (competitor limitations, underserved users)
- F: Feasibility (implementation difficulty)

Missing evidence is NEVER treated as positive evidence.
"""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.models import OpportunityScore, Problem

_DEMAND_BASE = {"Very High": 86.0, "High": 72.0, "Moderate": 52.0, "Low": 30.0}
_SEVERITY_BASE = {"High": 84.0, "Medium": 60.0, "Low": 34.0}
_FEASIBILITY_BASE = {"Easy": 86.0, "Moderate": 64.0, "Hard": 38.0}


def compute_and_save_score(db: Session, problem: Problem) -> OpportunityScore:
    independent_sources = sum(1 for link in problem.source_links if link.is_independent)
    verified_sources = sum(
        1 for link in problem.source_links if link.source and link.source.verification_status == "verified"
    )
    competitors_count = len(problem.competitors)
    has_analysis = problem.analysis is not None and problem.analysis.status == "completed"

    # Evidence score: strictly grounded in actual linked sources
    if independent_sources == 0:
        evidence = 10.0
        evidence_exp = "No independent external sources linked yet (provisional)."
        confidence = "Provisional"
        is_provisional = True
    elif independent_sources == 1:
        evidence = 38.0 + (10.0 if verified_sources else 0.0)
        evidence_exp = f"1 source linked ({verified_sources} verified). Add more independent sources for stronger confidence."
        confidence = "Low"
        is_provisional = not bool(verified_sources)
    else:
        evidence = min(96.0, 48.0 + independent_sources * 10.0 + verified_sources * 6.0)
        evidence_exp = f"{independent_sources} independent source(s) linked ({verified_sources} verified)."
        confidence = "High" if verified_sources >= 2 and independent_sources >= 3 else "Medium"
        is_provisional = problem.is_demo or not has_analysis

    # Demand score
    demand = _DEMAND_BASE.get(problem.demand_level, 50.0)
    if problem.source_upvotes is not None and problem.source_upvotes > 50:
        demand = min(96.0, demand + 8.0)
    if not has_analysis and independent_sources <= 1:
        demand = min(demand, 60.0)
    demand_exp = f"Derived from demand signal '{problem.demand_level}'" + (
        f" and {problem.source_upvotes} source upvotes." if problem.source_upvotes is not None else "."
    )

    # Severity score
    severity = _SEVERITY_BASE.get(problem.priority, 55.0)
    severity_exp = f"Based on priority '{problem.priority}' and pain level '{problem.pain_level}'."

    # Market gap score
    if has_analysis and problem.analysis and problem.analysis.evidence_backed_gaps:
        gap_count = len(problem.analysis.evidence_backed_gaps)
        market_gap = min(94.0, 58.0 + gap_count * 8.0 - max(0, competitors_count - 4) * 3.0)
        gap_exp = f"{gap_count} documented gap(s) across {competitors_count} reviewed competitor(s)."
    elif competitors_count > 0:
        market_gap = max(35.0, 74.0 - competitors_count * 5.0)
        gap_exp = f"{competitors_count} existing solution(s) noted; deep gap analysis pending."
    else:
        market_gap = 45.0
        gap_exp = "Competitor landscape not yet deeply researched (conservative baseline)."

    # Feasibility score
    feasibility = _FEASIBILITY_BASE.get(problem.difficulty, 60.0)
    feasibility_exp = f"Estimated difficulty is '{problem.difficulty}' (AI-assisted estimate)."

    if competitors_count == 0:
        comp_level = "Unknown"
    elif competitors_count <= 2:
        comp_level = "Low"
    elif competitors_count <= 4:
        comp_level = "Moderate"
    else:
        comp_level = "High"

    total = round(
        0.25 * evidence + 0.20 * demand + 0.20 * severity + 0.20 * market_gap + 0.15 * feasibility,
        1,
    )

    explanations = {
        "evidence": evidence_exp,
        "demand": demand_exp,
        "severity": severity_exp,
        "market_gap": gap_exp,
        "feasibility": feasibility_exp,
        "formula": "0.25×Evidence + 0.20×Demand + 0.20×Severity + 0.20×Market Gap + 0.15×Feasibility",
    }

    existing = problem.score
    if existing is None:
        existing = OpportunityScore(problem_id=problem.id)
        db.add(existing)

    existing.total_score = total
    existing.evidence_score = round(evidence, 1)
    existing.demand_score = round(demand, 1)
    existing.severity_score = round(severity, 1)
    existing.market_gap_score = round(market_gap, 1)
    existing.feasibility_score = round(feasibility, 1)
    existing.explanations = explanations
    existing.implementation_difficulty = problem.difficulty
    existing.competition_level = comp_level
    existing.evidence_confidence = confidence
    existing.is_provisional = is_provisional
    db.flush()
    return existing
