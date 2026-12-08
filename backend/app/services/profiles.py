from ..models import Profile


def serialize_profile(profile: Profile) -> dict:
    projects = []
    seen_projects = set()
    for membership in profile.project_memberships:
        project = membership.project
        if project.id in seen_projects:
            continue
        seen_projects.add(project.id)
        projects.append({
            "id": project.id,
            "title": project.title,
            "category": project.category,
        })

    return {
        "id": profile.id,
        "name": profile.name,
        "branch": profile.branch,
        "department": profile.department,
        "academic_year": profile.academic_year,
        "availability": profile.availability,
        "is_demo": profile.is_demo,
        "bio": profile.bio,
        "interests": profile.interests or [],
        "preferred_roles": profile.preferred_roles or [],
        "github_url": profile.github_url,
        "linkedin_url": profile.linkedin_url,
        "portfolio_url": profile.portfolio_url,
        "skills": [
            {
                "name": link.skill.name,
                "category": link.skill.category,
                "proficiency": link.proficiency,
            }
            for link in profile.student_skills
        ],
        "projects": projects,
    }
