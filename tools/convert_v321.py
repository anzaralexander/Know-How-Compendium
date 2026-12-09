# ONE-TIME converter from the V3.2.1 workbook (kept for reference). Its output now lives in the
# master ENTRIES workbook; publish with tools/export_public.py instead of running this again.
"""One-time conversion of the V3.2.1 workbook into the provisional V4 CSV files.

Usage:  python3 tools/convert_v321.py path/to/Capability_Compendium_V3.2.1.xlsx data/

Reads the workbook (never writes to it) and produces:
  data/entries.csv        one row per entry, all five content types
  data/field_details.csv  extra columns for Field Guides
  data/synonyms.csv       starter synonym groups

The schema is PROVISIONAL until ChatGPT and the founder approve it.
Once the master workbook uses the new columns, this script is no longer needed:
the founder exports the sheets to CSV directly.
"""
import csv
import re
import sys

import openpyxl

ENTRY_COLS = [
    "id", "type", "status", "title", "aliases", "summary", "first_step", "steps",
    "check", "pro_tip", "prompt", "safety", "evidence", "url", "url_label",
    "intent", "topic", "level", "cost", "region", "priority", "risk", "related",
    "source", "last_verified", "verified_by", "internal_notes", "legacy_title",
]
FIELD_COLS = [
    "id", "actual_work", "deliverables", "entry_level_tasks", "field_vs_office",
    "tools", "standards", "organizations", "college_vs_work",
    "professionals_still_verify", "path_type", "field_family",
]

GOAL_TO_INTENT = {
    "Learn a skill": "Learn something",
    "Fix / maintain": "Fix something",
    "Build / invent": "Build something",
    "Find resources": "Find parts and tools",
    "Use AI / automate": "Use AI",
    "Career / school": "Explore careers",
    "Explore engineering": "Engineering",
}
TOPIC_TO_INTENT = {
    "AI & Automation": "Use AI",
    "Computers & Coding": "Build something",
    "Robotics & Electronics": "Build something",
    "CAD & Fabrication": "Build something",
    "Agriculture & Gardening": "Build something",
    "Home Renovation & Repair": "Fix something",
    "Home & DIY": "Fix something",
    "Cars & Automotive": "Fix something",
    "Careers & Employment": "Explore careers",
    "Books & Research": "Learn something",
    "Learning & Education": "Learn something",
    "Productivity & Organization": "Learn something",
    "Creative Skills": "Learn something",
    "Tools Parts & Materials": "Find parts and tools",
    "Money & Adult Life": "Money and life",
    "Business & Entrepreneurship": "Money and life",
    "Everyday Skills & Safety": "Money and life",
}
AZ_NAMES = {
    "Arizona 811", "Arizona Registrar of Contractors", "Phoenix Planning & Development",
    "UA Cooperative Extension", "Arizona Master Gardener", "ARIZONA@WORK",
    "Arizona Board of Technical Registration", "MAG Specifications and Details",
    "ADOT Roadway Design Standards", "ADOT CADD", "Tempe Standards & Details", "ADEQ",
}
GENERIC_STEPS = {
    "Explore the site and try one relevant example.",
    "Search for a topic or chapter related to your task.",
    "Choose a beginner lesson and try it.",
    "Search for a specific item; compare specifications and cost.",
    "Search for your specific task; check required tools and safety.",
}
# Pro Tips attach to the entry they belong to (matched by legacy title).
PRO_TIP_TARGET = {
    "Research": "Research",
    "Books": "Find free books and audiobooks",
    "Car repair": "Maintain or troubleshoot your car",
    "Car tools": "AutoZone Repair Help",
    "Home renovation": "Plan a home renovation",
    "Parts sourcing": "Find mechanical parts and hardware",
    "Engineering standards": "Read real civil engineering drawings",
    "Job hunting": "Find a job or apprenticeship",
    "Building technology": "Turn an idea into a working prototype",
    "Automation": "Automate a repetitive task",
    "AI": "Learn with AI without becoming dependent",
    "Digital security": "CISA Secure Our World",
}
SYNONYMS = [
    "car; vehicle; auto; automotive; automobile",
    "fix; repair; troubleshoot; maintain",
    "job; jobs; career; employment; work",
    "resume; cv",
    "code; coding; programming; program",
    "computer; pc; laptop",
    "phone; smartphone; cellphone; iphone; android",
    "bike; bicycle",
    "college; university",
    "money; finance; finances",
    "ai; artificial intelligence; chatgpt; chatbot",
    "solidworks; solid works",
    "3d; three-d",
    "print; printing; printer",
    "electrical; electricity; electric",
    "house; home",
    "book; books; ebook; ebooks",
]


def s(v):
    return "" if v is None else str(v).strip()


def rows(ws, ncols):
    for r in ws.iter_rows(min_row=5, max_col=ncols, values_only=True):
        if r[0]:
            yield [s(x) for x in r]


def split_seq(text):
    parts = [p.strip() for p in re.split(r"\s*→\s*", text) if p.strip()]
    return "\n".join(parts)


def clean_aliases(keywords, summary):
    # Drop the copied summary at the start of the keyword field (finding 4).
    k = keywords
    if summary and k.lower().startswith(summary.lower()):
        k = k[len(summary):]
    parts = [p.strip() for p in re.split(r";", k) if p.strip()]
    seen, out = set(), []
    for p in parts:
        if p.lower() not in seen:
            seen.add(p.lower())
            out.append(p)
    return "; ".join(out)


def main(src, outdir):
    wb = openpyxl.load_workbook(src, read_only=True, data_only=True)
    entries, fields = [], []

    def add(prefix, n, **kw):
        e = {c: "" for c in ENTRY_COLS}
        e.update(kw)
        e["id"] = f"{prefix}-{n:04d}"
        e["status"] = "Published"
        e.setdefault("region", "")
        if not e["region"]:
            e["region"] = "US"
        if not e["risk"]:
            e["risk"] = "None"
        entries.append(e)
        return e

    # Quick Guides
    n = 0
    for A, B, C, D, E, F, G, H in rows(wb["QUICK GUIDES"], 8):
        n += 1
        add("G", n, type="Quick Guide", title=A, legacy_title=A, aliases=H,
            first_step=D, url=F, url_label=E, check=G,
            intent=GOAL_TO_INTENT.get(B, ""), level=C, priority="1",
            source="V3.2.1 Quick Guides")

    # AI Playbook entries become Quick Guides with a prompt
    for A, B, C, D, E in rows(wb["AI PLAYBOOK"], 5):
        n += 1
        add("G", n, type="Quick Guide", title=A, legacy_title=A,
            steps=split_seq(C), prompt=D, check=E, intent="Use AI",
            level=B, priority="1", topic="AI & Automation",
            aliases="ai; prompt; " + A.lower(), source="V3.2.1 AI Playbook")

    # Roadmaps become Learning Paths
    n = 0
    for A, B, C, D in rows(wb["ROADMAPS"], 4):
        n += 1
        add("P", n, type="Learning Path", title=A, legacy_title=A,
            steps=split_seq(B), evidence=D,
            summary="A practical sequence from first step to proof you can do it.",
            internal_notes="Resources: " + C, priority="1",
            source="V3.2.1 Roadmaps")

    # Engineering Fields become Field Guides
    n = 0
    for A, B, C, D, E, F, G, H, I, J, K, L in rows(wb["ENGINEERING FIELDS"], 12):
        n += 1
        title = A if "engineering" in A.lower() else A + " engineering"
        e = add("F", n, type="Field Guide", title=title, legacy_title=A,
                aliases=L, summary=B, first_step=G, url=K,
                url_label="Starting reference", intent="Engineering; Explore careers",
                topic="Engineering fields", level="Beginner", priority="1",
                source="V3.2.1 Engineering Fields")
        fields.append({"id": e["id"], "actual_work": B, "deliverables": C,
                       "tools": D, "standards": E, "organizations": F,
                       "college_vs_work": H, "field_family": I, "path_type": J,
                       "entry_level_tasks": "", "field_vs_office": "",
                       "professionals_still_verify": ""})

    # Resources
    n = 0
    for A, B, C, D, E, F, G, H, I, J, K, L in rows(wb["RESOURCE DATABASE"], 12):
        n += 1
        intents = []
        if "Engineering" in B:
            intents.append("Engineering")
        elif B in TOPIC_TO_INTENT:
            intents.append(TOPIC_TO_INTENT[B])
        if C == "Discovery" and "Discover" not in intents:
            intents.append("Discover")
        source = "V3.2.1 Resources"
        if L:
            first = L.split(";")[0].strip()
            if "student" in first.lower() or "interest" in first.lower():
                source = first
        add("R", n, type="Resource", title=A, legacy_title=A,
            aliases=clean_aliases(K, H), summary=H, first_step=I, url=J,
            url_label=A, intent="; ".join(intents), topic=B, level=D, cost=E,
            region="AZ" if A in AZ_NAMES else "US", priority=F or "2",
            source=source, internal_notes=L)

    # Discover becomes Discovery
    n = 0
    for A, B, C, D in rows(wb["DISCOVER"], 4):
        n += 1
        add("D", n, type="Discovery", title=A, legacy_title=A,
            summary=f"Did you know you can {A[0].lower() + A[1:]}?",
            first_step=C, url=D, url_label=B, intent="Discover",
            level="Beginner", priority="1", source="V3.2.1 Discover")

    # Pro Tips attach to their entries
    by_title = {}
    for e in entries:
        by_title.setdefault(e["legacy_title"], e)
    for A, B, C, D in rows(wb["PRO TIPS"], 4):
        target = by_title.get(PRO_TIP_TARGET.get(A, ""))
        tip = f"{B} {D}".strip()
        if target is not None:
            target["pro_tip"] = (target["pro_tip"] + " " + tip).strip()

    # Roadmap resource names become related IDs where a matching entry exists
    lower = {}
    for e in entries:
        if e["type"] != "Learning Path":
            lower.setdefault(e["legacy_title"].lower(), e["id"])
    alias = {"kbb": "kelley blue book", "nhtsa": "nhtsa recalls", "sba": "sba business guide",
             "make": "make templates", "n8n": "n8n ai workflows", "bls": "bls occupational outlook handbook",
             "arduino": "arduino documentation", "cs50": "harvard cs50", "o*net": "o*net online",
             "arizona roc": "arizona registrar of contractors", "home depot diy guides": "home depot diy guides",
             "engineering fields": "", "chatgpt voice where approved": "chatgpt"}
    for e in entries:
        if e["type"] == "Learning Path" and e["internal_notes"].startswith("Resources: "):
            ids = []
            for name in e["internal_notes"][len("Resources: "):].split(";"):
                key = alias.get(name.strip().lower(), name.strip().lower())
                if key and key in lower and lower[key] not in ids:
                    ids.append(lower[key])
            e["related"] = "; ".join(ids[:5])

    # Mark generic first steps so they are easy to find and rewrite
    for e in entries:
        if e["first_step"] in GENERIC_STEPS:
            e["internal_notes"] = ("GENERIC FIRST STEP; " + e["internal_notes"]).strip("; ")

    with open(f"{outdir}/entries.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=ENTRY_COLS)
        w.writeheader()
        w.writerows(entries)
    with open(f"{outdir}/field_details.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=FIELD_COLS)
        w.writeheader()
        w.writerows(fields)
    with open(f"{outdir}/synonyms.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["group"])
        for g in SYNONYMS:
            w.writerow([g])
    counts = {}
    for e in entries:
        counts[e["type"]] = counts.get(e["type"], 0) + 1
    print(len(entries), "entries", counts)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
