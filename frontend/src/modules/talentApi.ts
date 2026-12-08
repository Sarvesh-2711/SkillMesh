import type {
  CreatedTeam,
  MatchingResponse,
  ProjectBrief,
  SkillRecord,
  SkillRequirement,
  TalentGraph,
  TalentProfile,
  TeamAnalysis,
} from './talentTypes'

const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:8000'

export class TalentApiError extends Error {
  readonly status?: number

  constructor(message: string, status?: number) {
    super(message)
    this.status = status
    this.name = 'TalentApiError'
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${apiBase}${path}`, {
      ...init,
      headers: {
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...init?.headers,
      },
    })
  } catch {
    throw new TalentApiError(`Could not connect to SkillMesh API at ${apiBase}.`)
  }
  if (!response.ok) {
    let message = `Request failed with status ${response.status}.`
    try {
      const body = await response.json() as { detail?: string }
      if (body.detail) message = body.detail
    } catch {
      // Keep the HTTP status message when the server does not return JSON.
    }
    throw new TalentApiError(message, response.status)
  }
  return response.json() as Promise<T>
}

export function getSkills(): Promise<SkillRecord[]> {
  return request('/api/skills')
}

export function getTalent(params: Record<string, string> = {}): Promise<TalentProfile[]> {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => Boolean(value)))
  return request(`/api/talent${query.size ? `?${query.toString()}` : ''}`)
}

export function getTalentProfile(studentId: string): Promise<TalentProfile> {
  return request(`/api/talent/${encodeURIComponent(studentId)}`)
}

export function getTalentGraph(): Promise<TalentGraph> {
  return request('/api/graph')
}

export function getProjects(): Promise<ProjectBrief[]> {
  return request('/api/projects')
}

export function createProject(input: Omit<ProjectBrief, 'id' | 'is_demo'>): Promise<ProjectBrief> {
  return request('/api/projects', { method: 'POST', body: JSON.stringify(input) })
}

export function recommendTeam(input: {
  project_name: string
  project_description: string
  category: string
  team_size: number
  availability_requirements: string[]
  required_skills: SkillRequirement[]
}): Promise<MatchingResponse> {
  return request('/api/matching/recommend', { method: 'POST', body: JSON.stringify(input) })
}

export function analyzeTeam(input: { member_ids: string[]; required_skills: SkillRequirement[] }): Promise<TeamAnalysis> {
  return request('/api/teams/analyze', { method: 'POST', body: JSON.stringify(input) })
}

export function createTeam(input: {
  name: string
  description: string
  project_id: string | null
  member_ids: string[]
  required_skills: SkillRequirement[]
}): Promise<CreatedTeam> {
  return request('/api/teams', { method: 'POST', body: JSON.stringify(input) })
}
