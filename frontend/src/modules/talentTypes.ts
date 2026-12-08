export type SkillRequirement = { name: string; importance: number }

export type TalentSkill = {
  name: string
  category: string
  proficiency: number
}

export type TalentProfile = {
  id: string
  name: string
  branch: string
  department: string
  academic_year: string
  availability: string
  bio: string
  interests: string[]
  preferred_roles: string[]
  github_url?: string | null
  linkedin_url?: string | null
  portfolio_url?: string | null
  is_demo: boolean
  skills: TalentSkill[]
  projects: { id: string; title: string; category: string }[]
  is_guest_temporary?: boolean
}

export type SkillRecord = { id: string; name: string; category: string }

export type GraphNodeData = {
  id: string
  kind: 'student' | 'skill' | 'project' | 'interest'
  name: string
  department?: string
  academic_year?: string
  availability?: string
  category?: string
  description?: string
  skills?: { name: string; proficiency: number }[]
  interests?: string[]
  preferred_roles?: string[]
  required_skills?: SkillRequirement[]
  is_demo?: boolean
}

export type GraphEdgeData = {
  id: string
  source: string
  target: string
  relation: 'has_skill' | 'requires' | 'member_of' | 'interested_in' | string
  label: string
}

export type TalentGraph = {
  nodes: GraphNodeData[]
  edges: GraphEdgeData[]
  data_source: string
}

export type ProjectBrief = {
  id: string
  title: string
  description: string
  category: string
  team_size: number
  deadline: string | null
  is_demo: boolean
  required_skills: SkillRequirement[]
}

export type CandidateMatch = {
  id: string
  name: string
  department: string
  academic_year: string
  availability: string
  is_demo: boolean
  match_score: number
  skills_contributed: { name: string; category: string; proficiency: number; importance: number }[]
  complementary_skills: string[]
  missing_skills: string[]
  matching_interests: string[]
  score_breakdown: {
    required_skill_coverage: number
    proficiency: number
    project_relevance: number
    interest_alignment: number
    availability: number
  }
  why_recommended: string[]
}

export type MatchingResponse = {
  project_name: string
  individual_matches: CandidateMatch[]
  best_team: {
    members: { student_id: string; student_name: string; skills_contributed: string[]; availability: string }[]
    team_size: number
    team_score: number
    skill_coverage_percentage: number
    missing_skills: string[]
    covered_skills: string[]
  }
  alternative_teams: {
    members: { student_id: string; student_name: string; skills_contributed: string[]; availability: string }[]
    team_size: number
    team_score: number
    skill_coverage_percentage: number
    missing_skills: string[]
    covered_skills: string[]
  }[]
  team_contribution_summary: TeamAnalysis
}

export type TeamAnalysis = {
  skill_coverage_percentage: number
  balance_score: number
  required_vs_available: {
    name: string
    importance: number
    available: boolean
    best_proficiency: number
    contributors: string[]
  }[]
  covered_skills: string[]
  missing_skills: string[]
  duplicate_skills: { name: string; member_count: number }[]
  strengths: string[]
  weaknesses: string[]
  role_distribution: { role: string; members: number }[]
  recommended_additional_members?: CandidateMatch[]
  team_members?: { id: string; name: string; department: string }[]
}

export type CreatedTeam = {
  id: string
  name: string
  description: string
  project_id: string | null
  member_ids: string[]
  required_skills: SkillRequirement[]
  created_at: string
}
