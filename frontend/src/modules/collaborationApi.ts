import type {
  ActionItem,
  ActionPriority,
  ActionStatus,
  AgendaItem,
  CalendarEvent,
  CollaborationNotification,
  CollaborationProject,
  Collaborator,
  Invitation,
  Meeting,
  MeetingInput,
  MeetingNotes,
  Team,
  TeamAnalysis,
  TeamRole,
} from './collaborationTypes'

const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:8000'

export class CollaborationApiError extends Error {
  readonly status?: number

  constructor(message: string, status?: number) {
    super(message)
    this.status = status
    this.name = 'CollaborationApiError'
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
    throw new CollaborationApiError(`Could not connect to SkillMesh API at ${apiBase}.`)
  }
  if (!response.ok) {
    let message = `Request failed with status ${response.status}.`
    try {
      const body = await response.json() as { detail?: string }
      if (body.detail) message = body.detail
    } catch {
      // Use the status message when the server does not return JSON.
    }
    throw new CollaborationApiError(message, response.status)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

function jsonBody(value: unknown): RequestInit {
  return { method: 'POST', body: JSON.stringify(value) }
}

export const getTeams = () => request<Team[]>('/api/teams')
export const getTeam = (id: string) => request<Team>(`/api/teams/${encodeURIComponent(id)}`)

export function createTeam(input: {
  name: string
  description: string
  project_id: string | null
  member_ids: string[]
  member_roles: Record<string, TeamRole>
  required_skills: { name: string; importance: number }[]
}) {
  return request<Team>('/api/teams', jsonBody(input))
}

export function updateTeam(id: string, input: Partial<Pick<Team, 'name' | 'description' | 'project_id' | 'required_skills'>>) {
  return request<Team>(`/api/teams/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(input) })
}

export function addTeamMember(id: string, profileId: string, role: TeamRole) {
  return request<Team>(`/api/teams/${encodeURIComponent(id)}/members`, jsonBody({ profile_id: profileId, role }))
}

export function updateTeamMemberRole(id: string, profileId: string, role: TeamRole) {
  return request<Team>(`/api/teams/${encodeURIComponent(id)}/members/${encodeURIComponent(profileId)}`, {
    method: 'PUT',
    body: JSON.stringify({ role }),
  })
}

export function removeTeamMember(id: string, profileId: string) {
  return request<void>(`/api/teams/${encodeURIComponent(id)}/members/${encodeURIComponent(profileId)}`, { method: 'DELETE' })
}

export function getMeetings() {
  return request<Meeting[]>('/api/meetings')
}

export function getMeeting(id: string) {
  return request<Meeting>(`/api/meetings/${encodeURIComponent(id)}`)
}

export function createMeeting(input: MeetingInput) {
  return request<Meeting>('/api/meetings', jsonBody(input))
}

export function updateMeeting(id: string, input: Partial<MeetingInput>) {
  return request<Meeting>(`/api/meetings/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(input) })
}

export function cancelMeeting(id: string) {
  return request<void>(`/api/meetings/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export function addAgendaItem(id: string, input: {
  title: string
  description: string
  owner_profile_id: string | null
  estimated_minutes: number
}) {
  return request<AgendaItem>(`/api/meetings/${encodeURIComponent(id)}/agenda`, jsonBody(input))
}

export function updateAgendaItem(meetingId: string, itemId: string, input: Partial<Pick<AgendaItem, 'title' | 'description' | 'owner_profile_id' | 'estimated_minutes' | 'completed'>>) {
  return request<AgendaItem>(`/api/meetings/${encodeURIComponent(meetingId)}/agenda/${encodeURIComponent(itemId)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  })
}

export function reorderAgenda(meetingId: string, itemIds: string[]) {
  return request<AgendaItem[]>(`/api/meetings/${encodeURIComponent(meetingId)}/agenda/order`, {
    method: 'PUT',
    body: JSON.stringify({ item_ids: itemIds }),
  })
}

export function deleteAgendaItem(meetingId: string, itemId: string) {
  return request<void>(`/api/meetings/${encodeURIComponent(meetingId)}/agenda/${encodeURIComponent(itemId)}`, { method: 'DELETE' })
}

export function getMeetingNotes(meetingId: string) {
  return request<MeetingNotes>(`/api/meetings/${encodeURIComponent(meetingId)}/notes`)
}

export function saveMeetingNotes(meetingId: string, input: Pick<MeetingNotes, 'markdown' | 'manual_summary'>) {
  return request<MeetingNotes>(`/api/meetings/${encodeURIComponent(meetingId)}/notes`, { method: 'PUT', body: JSON.stringify(input) })
}

export function addMeetingDecision(meetingId: string, text: string, ownerProfileId: string | null) {
  return request(`/api/meetings/${encodeURIComponent(meetingId)}/decisions`, jsonBody({
    text,
    owner_profile_id: ownerProfileId,
  }))
}

export function getActionItems(filters: { status?: ActionStatus; priority?: ActionPriority; member_id?: string; project_id?: string } = {}) {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => Boolean(value)) as [string, string][])
  return request<ActionItem[]>(`/api/action-items${query.size ? `?${query.toString()}` : ''}`)
}

export function createActionItem(input: Pick<ActionItem, 'title' | 'description' | 'assigned_profile_id' | 'due_date' | 'priority' | 'status' | 'meeting_id' | 'project_id'>) {
  return request<ActionItem>('/api/action-items', jsonBody(input))
}

export function updateActionItem(id: string, input: Partial<Pick<ActionItem, 'title' | 'description' | 'assigned_profile_id' | 'due_date' | 'priority' | 'status' | 'meeting_id' | 'project_id'>>) {
  return request<ActionItem>(`/api/action-items/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(input) })
}

export function deleteActionItem(id: string) {
  return request<void>(`/api/action-items/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export function getInvitations() {
  return request<Invitation[]>('/api/invitations')
}

export function inviteToTeam(teamId: string, profileId: string, role: TeamRole) {
  return request<Invitation>('/api/invitations', jsonBody({ team_id: teamId, profile_id: profileId, role }))
}

export function respondToInvitation(id: string, response: 'accept' | 'decline') {
  return request<Invitation>(`/api/invitations/${encodeURIComponent(id)}/${response}`, { method: 'POST' })
}

export function getNotifications(unreadOnly = false) {
  return request<CollaborationNotification[]>(`/api/notifications?unread_only=${unreadOnly}&limit=50`)
}

export function markNotificationRead(id: string) {
  return request<CollaborationNotification>(`/api/notifications/${encodeURIComponent(id)}/read`, jsonBody({}))
}

export function getCalendarEvents(start: string, end: string) {
  const query = new URLSearchParams({ start, end })
  return request<{ start: string; end: string; events: CalendarEvent[] }>(`/api/calendar?${query.toString()}`)
}

export function getProjects() {
  return request<CollaborationProject[]>('/api/projects')
}

export function getCollaborators() {
  return request<Collaborator[]>('/api/talent')
}

export function analyzeTeam(input: { member_ids: string[]; required_skills: { name: string; importance: number }[] }) {
  return request<TeamAnalysis & { recommended_additional_members?: { id: string; name: string; department: string; skills_contributed: { name: string }[] }[] }>('/api/teams/analyze', jsonBody(input))
}

export function updateInvitationStatus(id: string, accepted: boolean) {
  return respondToInvitation(id, accepted ? 'accept' : 'decline')
}
