import re
from collections import Counter
from typing import Any

from ..models import Profile


def normalize(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", value.casefold()).strip()


def tokens(value: str) -> set[str]:
    return {token for token in normalize(value).split() if len(token) > 2}


def _requirements(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [
        {"name": item["name"].strip(), "importance": float(item.get("importance", 1.0))}
        for item in items
    ]


def _candidate_data(profile: Profile) -> dict[str, Any]:
    skill_levels = {
        normalize(link.skill.name): {
            "name": link.skill.name,
            "category": link.skill.category,
            "proficiency": link.proficiency,
        }
        for link in profile.student_skills
    }
    return {
        "profile": profile,
        "skills": skill_levels,
        "skill_categories": {skill["category"] for skill in skill_levels.values()},
    }


def _candidate_score(
    candidate: dict[str, Any],
    required_skills: list[dict[str, Any]],
    project_context: str,
    availability_requirements: list[str],
) -> dict[str, Any]:
    profile = candidate["profile"]
    skill_levels = candidate["skills"]
    total_importance = sum(item["importance"] for item in required_skills) or 1.0
    covered_importance = 0.0
    weighted_proficiency = 0.0
    skills_contributed = []
    missing_skills = []

    for requirement in required_skills:
        key = normalize(requirement["name"])
        skill = skill_levels.get(key)
        if skill is None:
            missing_skills.append(requirement["name"])
            continue
        weight = requirement["importance"]
        normalized_proficiency = min(skill["proficiency"], 5) / 5
        covered_importance += weight
        weighted_proficiency += weight * normalized_proficiency
        skills_contributed.append({
            "name": skill["name"],
            "category": skill["category"],
            "proficiency": skill["proficiency"],
            "importance": weight,
        })

    coverage = covered_importance / total_importance
    proficiency = weighted_proficiency / (covered_importance or 1.0)
    context_tokens = tokens(project_context)
    extra_skills = [
        skill
        for key, skill in skill_levels.items()
        if key not in {normalize(item["name"]) for item in required_skills}
    ]
    relevant_extras = [
        skill for skill in extra_skills
        if tokens(skill["name"]) & context_tokens or tokens(skill["category"]) & context_tokens
    ]
    relevance = min(len(relevant_extras) / 2, 1.0)
    interests = profile.interests or []
    matching_interests = sorted(
        interest for interest in interests
        if tokens(interest) & context_tokens
    )
    interest_score = min(len(matching_interests) / 2, 1.0)

    requested_availability = [normalize(value) for value in availability_requirements if normalize(value)]
    if not requested_availability:
        availability_score = 1.0
    else:
        profile_availability = normalize(profile.availability)
        availability_score = 1.0 if any(
            request in profile_availability or profile_availability in request
            for request in requested_availability
        ) else 0.0

    score = (
        coverage * 0.60
        + proficiency * 0.20
        + relevance * 0.08
        + interest_score * 0.07
        + availability_score * 0.05
    )
    if skills_contributed:
        explanation = [
            f"Directly covers {len(skills_contributed)} of {len(required_skills)} required skills.",
            f"Brings {', '.join(skill['name'] for skill in skills_contributed)} at the listed proficiency levels.",
        ]
    else:
        explanation = ["Does not yet cover the required skills directly."]
    if matching_interests:
        explanation.append(f"Related interests: {', '.join(matching_interests[:3])}.")
    if availability_score == 1 and requested_availability:
        explanation.append(f"Availability matches {profile.availability}.")
    elif requested_availability:
        explanation.append(f"Availability ({profile.availability}) does not match the requested schedule.")
    if relevant_extras:
        explanation.append(f"Additional relevant skills: {', '.join(skill['name'] for skill in relevant_extras[:3])}.")

    return {
        "id": profile.id,
        "name": profile.name,
        "department": profile.department,
        "academic_year": profile.academic_year,
        "availability": profile.availability,
        "is_demo": profile.is_demo,
        "match_score": round(score * 100),
        "skills_contributed": skills_contributed,
        "complementary_skills": [skill["name"] for skill in relevant_extras],
        "missing_skills": missing_skills,
        "matching_interests": matching_interests,
        "score_breakdown": {
            "required_skill_coverage": round(coverage * 100),
            "proficiency": round(proficiency * 100),
            "project_relevance": round(relevance * 100),
            "interest_alignment": round(interest_score * 100),
            "availability": round(availability_score * 100),
        },
        "why_recommended": explanation,
        "_candidate": candidate,
    }


def _team_metrics(
    candidates: list[dict[str, Any]],
    required_skills: list[dict[str, Any]],
) -> dict[str, Any]:
    skill_counts: Counter[str] = Counter()
    skill_levels: dict[str, list[tuple[int, str]]] = {}
    skill_categories: set[str] = set()
    for candidate in candidates:
        profile = candidate["profile"]
        for key, skill in candidate["skills"].items():
            skill_counts[key] += 1
            skill_levels.setdefault(key, []).append((skill["proficiency"], profile.name))
            skill_categories.add(skill["category"])

    total_importance = sum(item["importance"] for item in required_skills) or 1.0
    weighted_coverage = 0.0
    required_summary = []
    missing = []
    for requirement in required_skills:
        key = normalize(requirement["name"])
        levels = skill_levels.get(key, [])
        best_level = max((level for level, _ in levels), default=0)
        weighted_coverage += requirement["importance"] * (min(best_level, 5) / 5)
        if not levels:
            missing.append(requirement["name"])
        required_summary.append({
            "name": requirement["name"],
            "importance": requirement["importance"],
            "available": bool(levels),
            "best_proficiency": best_level,
            "contributors": [name for _, name in levels],
        })

    coverage_score = weighted_coverage / total_importance
    diversity_target = max(1, min(len(candidates), len(required_skills) or len(candidates)))
    diversity_score = min(len(skill_categories) / diversity_target, 1.0)
    balance_score = coverage_score * 0.8 + diversity_score * 0.2
    skill_names = {
        key: skill["name"]
        for candidate in candidates
        for key, skill in candidate["skills"].items()
    }
    duplicates = [
        {"name": skill_names[key], "member_count": count}
        for key, count in skill_counts.items() if count > 1
    ]

    strengths = []
    for requirement in required_skills:
        levels = skill_levels.get(normalize(requirement["name"]), [])
        if levels:
            top_level, member = max(levels)
            if top_level >= 4:
                strengths.append(f"{member} brings {requirement['name']} at proficiency {top_level}/5.")
    if skill_categories:
        strengths.append(f"The team spans {len(skill_categories)} skill categories.")
    weaknesses = [f"Missing required skill: {name}." for name in missing]

    role_counts: Counter[str] = Counter()
    for candidate in candidates:
        roles = candidate["profile"].preferred_roles or []
        if roles:
            role_counts.update(roles[:1])
        else:
            role_counts.update(candidate["skill_categories"])

    return {
        "skill_coverage_percentage": round(coverage_score * 100),
        "balance_score": round(balance_score * 100),
        "required_vs_available": required_summary,
        "covered_skills": [item["name"] for item in required_summary if item["available"]],
        "missing_skills": missing,
        "duplicate_skills": duplicates,
        "strengths": strengths,
        "weaknesses": weaknesses,
        "role_distribution": [{"role": role, "members": count} for role, count in role_counts.most_common()],
    }


def _choose_team(
    candidates: list[dict[str, Any]],
    required_skills: list[dict[str, Any]],
    team_size: int,
    forced_member: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    if not candidates or team_size <= 0:
        return []
    selected = [forced_member] if forced_member else []
    remaining = [candidate for candidate in candidates if candidate not in selected]
    while remaining and len(selected) < team_size:
        current_coverage = _team_metrics(selected, required_skills)["skill_coverage_percentage"] / 100
        best_candidate = None
        best_value = -1.0
        used_categories = set().union(*(item["skill_categories"] for item in selected)) if selected else set()
        for candidate in remaining:
            next_metrics = _team_metrics(selected + [candidate], required_skills)
            marginal = next_metrics["skill_coverage_percentage"] / 100 - current_coverage
            new_categories = candidate["skill_categories"] - used_categories
            value = marginal + len(new_categories) * 0.025
            if best_candidate is None or value > best_value or (
                value == best_value
                and candidate["profile"].name.casefold() < best_candidate["profile"].name.casefold()
            ):
                best_candidate = candidate
                best_value = value
        selected.append(best_candidate)
        remaining.remove(best_candidate)
    return selected


def _team_view(
    selected: list[dict[str, Any]],
    requirements: list[dict[str, Any]],
) -> dict[str, Any]:
    metrics = _team_metrics(selected, requirements)
    members = []
    for candidate in selected:
        profile = candidate["profile"]
        contributed = [
            skill["name"] for key, skill in candidate["skills"].items()
            if any(normalize(item["name"]) == key for item in requirements)
        ]
        members.append({
            "student_id": profile.id,
            "student_name": profile.name,
            "skills_contributed": contributed,
            "availability": profile.availability,
        })
    return {
        "members": members,
        "team_size": len(selected),
        "team_score": metrics["balance_score"],
        "skill_coverage_percentage": metrics["skill_coverage_percentage"],
        "missing_skills": metrics["missing_skills"],
        "covered_skills": metrics["covered_skills"],
    }


def recommend(
    profiles: list[Profile],
    required_skills: list[dict[str, Any]],
    project_name: str,
    project_description: str,
    category: str,
    team_size: int,
    availability_requirements: list[str] | None = None,
) -> dict[str, Any]:
    requirements = _requirements(required_skills)
    context = f"{project_name} {project_description} {category} {' '.join(item['name'] for item in requirements)}"
    availability = availability_requirements or []
    candidates = [_candidate_data(profile) for profile in profiles]
    assessments = [
        _candidate_score(candidate, requirements, context, availability)
        for candidate in candidates
    ]
    assessments.sort(key=lambda result: (-result["match_score"], result["name"].casefold()))
    team_size = min(max(team_size, 1), len(candidates)) if candidates else 0

    selected = _choose_team(candidates, requirements, team_size)
    team_metrics = _team_metrics(selected, requirements)
    best_team = _team_view(selected, requirements)
    best_ids = frozenset(candidate["profile"].id for candidate in selected)
    alternatives = []
    seen_teams = {best_ids}
    for assessment in assessments:
        candidate = assessment["_candidate"]
        alternate = _choose_team(candidates, requirements, team_size, candidate)
        team_ids = frozenset(member["profile"].id for member in alternate)
        if team_ids in seen_teams:
            continue
        seen_teams.add(team_ids)
        alternatives.append(_team_view(alternate, requirements))
        if len(alternatives) == 2:
            break
    individual_matches = [
        {key: value for key, value in assessment.items() if key != "_candidate"}
        for assessment in assessments[:6]
    ]

    return {
        "project_name": project_name,
        "individual_matches": individual_matches,
        "best_team": best_team,
        "alternative_teams": alternatives,
        "team_contribution_summary": team_metrics,
    }


def analyze_team(
    profiles: list[Profile],
    required_skills: list[dict[str, Any]],
) -> dict[str, Any]:
    return _team_metrics([_candidate_data(profile) for profile in profiles], _requirements(required_skills))
