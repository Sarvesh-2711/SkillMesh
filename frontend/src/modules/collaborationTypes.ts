export type TeamRole = 'Team Leader' | 'Developer' | 'Designer' | 'Researcher' | 'Presenter' | 'Tester' | 'Other'
export type MeetingType = 'Project Discussion' | 'Team Planning' | 'Technical Review' | 'Brainstorming' | 'Interview Preparation' | 'General Meeting'
export type ActionStatus = 'To Do' | 'In Progress' | 'Completed' | 'Blocked'
export type ActionPriority = 'Low' | 'Medium' | 'High' | 'Urgent'

export type Collaborator = {
  id: string
  name: string
  department: string
  academic_year: string
  availability: string
  is_demo: boolean
  skills: { name: string; category: string; proficiency: number }[]
}

export type CollaborationProject = {
  id: string
  title: string
  description: string
  category: string
  team_size: number
  deadline: string | null
  is_demo: boolean
  required_skills: { name: string; importance: number }[]
}

export type TeamMember = {
  id: string
  name: string
  department: string
  academic_year: string
  role: TeamRole | string
  is_demo: boolean
  skills: { name: string; category: string; proficiency: number }[]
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
}

export type Team = {
  id: string
  name: string
  description: string
  project_id: string | null
  project_title: string | null
  member_ids: string[]
  members: TeamMember[]
  required_skills: { name: string; importance: number }[]
  created_at: string
  is_demo: boolean
  skill_analysis: TeamAnalysis | null
}

export type AgendaItem = {
  id: string
  meeting_id: string
  title: string
  description: string
  owner_profile_id: string | null
  owner_name: string | null
  estimated_minutes: number
  sort_order: number
  completed: boolean
}

export type MeetingDecision = {
  id: string
  meeting_id: string
  text: string
  owner_profile_id: string | null
  owner_name: string | null
  created_at: string
}

export type MeetingNotes = {
  meeting_id: string
  markdown: string
  manual_summary: string
  updated_at: string | null
  summary_source: 'manual'
}

export type Meeting = {
  id: string
  title: string
  description: string
  project_id: string | null
  project_title: string | null
  starts_at: string
  timezone: string
  duration_minutes: number
  meeting_type: MeetingType
  status: 'scheduled' | 'cancelled' | 'completed'
  room_name: string
  room_url: string
  provider: string
  is_demo: boolean
  participant_ids: string[]
  participants: { id: string; name: string; department: string; role: string }[]
  agenda_items: AgendaItem[]
  notes: MeetingNotes | null
  decisions: MeetingDecision[]
}

export type MeetingInput = {
  title: string
  description: string
  project_id: string | null
  starts_at: string
  timezone: string
  duration_minutes: number
  participant_ids: string[]
  meeting_type: MeetingType
  agenda_items?: { title: string; description?: string; owner_profile_id?: string | null; estimated_minutes: number }[]
}

export type ActionItem = {
  id: string
  title: string
  description: string
  assigned_profile_id: string | null
  assigned_member_name: string | null
  due_date: string | null
  priority: ActionPriority
  status: ActionStatus
  meeting_id: string | null
  meeting_title: string | null
  project_id: string | null
  project_title: string | null
  created_at: string
  updated_at: string
}

export type Invitation = {
  id: string
  team_id: string
  team_name: string
  profile_id: string
  profile_name: string
  role: TeamRole
  status: 'pending' | 'accepted' | 'declined'
  guest_simulation: boolean
  created_at: string
}

export type CollaborationNotification = {
  id: string
  kind: string
  title: string
  message: string
  related_type: string | null
  related_id: string | null
  read: boolean
  created_at: string
}

export type CalendarEvent = {
  id: string
  type: 'meeting' | 'project_deadline' | 'action_deadline'
  title: string
  starts_at: string
  ends_at: string
  timezone: string | null
  status: string
  related_id: string | null
  related_title: string | null
}
