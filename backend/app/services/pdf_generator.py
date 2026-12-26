"""ReportLab PDF report generator for GapPulse Opportunity & Competitor Reports.

Includes clickable source URLs and strictly avoids fabricating missing data.
"""

from __future__ import annotations

import os
from datetime import datetime, timezone
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import (
    HRFlowable,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.models import Problem, Report

REPORTS_DIR = Path(__file__).resolve().parent.parent.parent / "generated_reports"


def _safe(text: str | None, fallback: str = "Not available") -> str:
    val = (text or "").strip()
    return escape(val) if val else fallback


def generate_opportunity_pdf(problem: Problem, report: Report) -> str:
    """Build a polished PDF report and return the absolute file path."""
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    out_path = REPORTS_DIR / f"{report.id}.pdf"

    doc = SimpleDocTemplate(
        str(out_path),
        pagesize=A4,
        leftMargin=1.8 * cm,
        rightMargin=1.8 * cm,
        topMargin=1.8 * cm,
        bottomMargin=1.8 * cm,
        title=f"GapPulse Report — {problem.title}",
        author="GapPulse Intelligence Platform",
    )

    styles = getSampleStyleSheet()
    brand_blue = colors.HexColor("#1D4ED8")
    navy = colors.HexColor("#0F172A")
    slate = colors.HexColor("#334155")
    muted = colors.HexColor("#64748B")
    soft_bg = colors.HexColor("#EFF6FF")
    border_col = colors.HexColor("#CBD5E1")

    h_title = ParagraphStyle("GPTitle", parent=styles["Title"], fontName="Helvetica-Bold", fontSize=20, textColor=navy, alignment=0, spaceAfter=4)
    h_sub = ParagraphStyle("GPSub", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=9, textColor=brand_blue, spaceAfter=10)
    h_sec = ParagraphStyle("GPSec", parent=styles["Heading2"], fontName="Helvetica-Bold", fontSize=12.5, textColor=navy, spaceBefore=14, spaceAfter=6)
    body = ParagraphStyle("GPBody", parent=styles["Normal"], fontName="Helvetica", fontSize=9.5, textColor=slate, leading=14, spaceAfter=4)
    small = ParagraphStyle("GPSmall", parent=styles["Normal"], fontName="Helvetica", fontSize=8, textColor=muted, leading=11)

    elements = []

    # Header banner
    status_note = "ILLUSTRATIVE DEMO DATA" if problem.is_demo else problem.validation_status.upper()
    elements.append(Paragraph(f"GAPPULSE REPORT  |  {escape(report.document_code)}  |  {escape(status_note)}", h_sub))
    elements.append(Paragraph(_safe(problem.title), h_title))
    elements.append(
        Paragraph(
            f"Category: {_safe(problem.category_label)}  •  Priority: {_safe(problem.priority)}  •  "
            f"Difficulty: {_safe(problem.difficulty)}  •  Demand: {_safe(problem.demand_level)}",
            small,
        )
    )
    elements.append(Spacer(1, 6))
    elements.append(HRFlowable(width="100%", thickness=1.5, color=brand_blue, spaceAfter=10))

    # Score summary table
    score = problem.score
    if score:
        score_data = [
            ["Gap Score", "Evidence (25%)", "Demand (20%)", "Severity (20%)", "Market Gap (20%)", "Feasibility (15%)"],
            [
                f"{score.total_score:.1f}/100",
                f"{score.evidence_score:.0f}",
                f"{score.demand_score:.0f}",
                f"{score.severity_score:.0f}",
                f"{score.market_gap_score:.0f}",
                f"{score.feasibility_score:.0f}",
            ],
        ]
        tbl = Table(score_data, colWidths=[2.9 * cm, 2.9 * cm, 2.8 * cm, 2.8 * cm, 3.0 * cm, 3.0 * cm])
        tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), brand_blue),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, 0), 8),
                    ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                    ("BACKGROUND", (0, 1), (-1, 1), soft_bg),
                    ("TEXTCOLOR", (0, 1), (-1, 1), navy),
                    ("FONTNAME", (0, 1), (-1, 1), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 1), (-1, 1), 11),
                    ("GRID", (0, 0), (-1, -1), 0.5, border_col),
                    ("TOPPADDING", (0, 0), (-1, -1), 6),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ]
            )
        )
        elements.append(tbl)
        prov = " (Provisional — insufficient verified research)" if score.is_provisional else ""
        elements.append(Spacer(1, 3))
        elements.append(Paragraph(f"AI-assisted estimate{prov}. Confidence: {_safe(score.evidence_confidence)}.", small))
    else:
        elements.append(Paragraph("Opportunity score has not been computed yet.", body))

    # 1. Executive Summary
    analysis = problem.analysis
    elements.append(Paragraph("1. Executive Summary", h_sec))
    if analysis and analysis.executive_summary:
        elements.append(Paragraph(_safe(analysis.executive_summary), body))
        for item in analysis.key_takeaways or []:
            elements.append(Paragraph(f"• {_safe(item)}", body))
    else:
        elements.append(Paragraph("Deep AI research summary is not yet available for this opportunity.", body))

    # 2. Problem Description & Affected Users
    elements.append(Paragraph("2. Problem Description & Affected Users", h_sec))
    elements.append(Paragraph(_safe(problem.description or problem.summary), body))
    elements.append(
        Paragraph(
            f"<b>Affected Users:</b> {_safe(problem.affected_users)}<br/>"
            f"<b>Location / Market:</b> {_safe(problem.target_location, 'Not specified')}",
            body,
        )
    )

    # 3. Evidence & Source Links
    elements.append(Paragraph("3. Evidence & Verified Sources", h_sec))
    if problem.source_links:
        for idx, link in enumerate(problem.source_links, 1):
            src = link.source
            if not src:
                continue
            url_esc = escape(src.url)
            pub_str = src.published_at.strftime("%Y-%m-%d") if src.published_at else "Date unavailable"
            ret_str = src.retrieved_at.strftime("%Y-%m-%d") if src.retrieved_at else "Unknown"
            label = "Direct excerpt" if src.is_direct_quote else "Summary"
            elements.append(
                Paragraph(
                    f"<b>[{idx}] {_safe(src.title)}</b> ({_safe(src.source_type)} • {escape(pub_str)} • retrieved {escape(ret_str)})<br/>"
                    f"<link href=\"{url_esc}\" color=\"#1D4ED8\">{url_esc}</link><br/>"
                    f"<i>{label}:</i> {_safe(link.supporting_excerpt or src.excerpt, 'No excerpt stored.')}",
                    small,
                )
            )
            elements.append(Spacer(1, 4))
    else:
        elements.append(Paragraph("Insufficient external source links currently attached.", body))

    # 4. Demand & Market Potential
    elements.append(Paragraph("4. Demand & Market Potential", h_sec))
    if analysis:
        if analysis.demand_signals:
            for sig in analysis.demand_signals:
                elements.append(Paragraph(f"• {_safe(sig)}", body))
        if analysis.tam_verified and analysis.tam_estimate_label:
            elements.append(Paragraph(f"<b>Market Size Estimate:</b> {_safe(analysis.tam_estimate_label)}", body))
            elements.append(Paragraph(f"<b>Methodology:</b> {_safe(analysis.tam_methodology)}", small))
        else:
            elements.append(
                Paragraph(
                    "<b>Market Size (TAM):</b> Insufficient verified market-size data. GapPulse does not fabricate revenue forecasts.",
                    body,
                )
            )
    else:
        elements.append(Paragraph("Insufficient verified demand and market-size data.", body))

    # 5. Competitor Analysis
    elements.append(Paragraph("5. Competitor Analysis & Existing Solutions", h_sec))
    if problem.competitors:
        rows = [["Solution", "Strengths", "Evidence-Backed Limitations", "Pricing"]]
        for comp in problem.competitors:
            pricing = comp.pricing_summary if comp.pricing_verified and comp.pricing_summary else "Unverified"
            rows.append(
                [
                    Paragraph(_safe(comp.name), small),
                    Paragraph(_safe("; ".join(comp.strengths[:2]), "Not listed"), small),
                    Paragraph(_safe("; ".join(comp.limitations[:2]), "Not documented"), small),
                    Paragraph(_safe(pricing), small),
                ]
            )
        ctbl = Table(rows, colWidths=[3.3 * cm, 4.7 * cm, 6.2 * cm, 3.2 * cm], repeatRows=1)
        ctbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E2E8F0")),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, 0), 8.5),
                    ("GRID", (0, 0), (-1, -1), 0.4, border_col),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        elements.append(ctbl)
    else:
        elements.append(Paragraph("No verified competitors recorded yet. Run deep research to populate.", body))

    # 6. Market Gaps & MVP Recommendations
    elements.append(Paragraph("6. Potential Market Gaps & Suggested MVP (AI-Assisted)", h_sec))
    if analysis:
        if analysis.evidence_backed_gaps:
            elements.append(Paragraph("<b>Evidence-Backed Gaps:</b>", body))
            for g in analysis.evidence_backed_gaps:
                elements.append(Paragraph(f"• {_safe(g)}", body))
        if analysis.mvp_concept:
            elements.append(Spacer(1, 4))
            elements.append(Paragraph(f"<b>Suggested MVP Concept:</b> {_safe(analysis.mvp_concept)}", body))
        if analysis.mvp_core_features:
            elements.append(Paragraph("<b>Core Features:</b> " + _safe(", ".join(analysis.mvp_core_features)), body))
        if analysis.mvp_suggested_tech:
            elements.append(Paragraph("<b>Suggested Tech:</b> " + _safe(", ".join(analysis.mvp_suggested_tech)), body))
        if analysis.mvp_risks:
            elements.append(Paragraph("<b>Key Risks:</b> " + _safe("; ".join(analysis.mvp_risks)), body))
    else:
        elements.append(Paragraph("Run research analysis to generate MVP recommendations and risk notes.", body))

    # Footer note
    elements.append(Spacer(1, 14))
    elements.append(HRFlowable(width="100%", thickness=0.6, color=border_col, spaceAfter=6))
    ts = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    elements.append(
        Paragraph(
            f"Generated by GapPulse v1.0 on {ts}. "
            + ("NOTICE: Contains clearly labeled illustrative demo data for local development." if problem.is_demo else "Source excerpts are preserved separately from AI-generated summaries."),
            small,
        )
    )

    doc.build(elements)
    return os.fspath(out_path)
