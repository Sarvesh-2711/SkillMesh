import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Bell,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  CircleAlert,
  Clock3,
  ExternalLink,
  FileText,
  LoaderCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Target,
  UsersRound,
  Video,
  X,
} from 'lucide-react'
import {
  addTeamMember,
  analyzeTeam,
  cancelMeeting,
  createActionItem,
  createMeeting,
  createTeam,
  deleteActionItem,
  getActionItems,
  getCollaborators,
  getInvitations,
  getMeetings,
  getNotifications,
  getProjects,
  getTeams,
  inviteToTeam,
  markNotificationRead,
  removeTeamMember,
  updateActionItem,
  updateMeeting,
  updateTeam,
  updateTeamMemberRole,
  updateInvitationStatus,
} from './collaborationApi'
import type {
  ActionItem,
  ActionPriority,
  ActionStatus,
  CollaborationNotification,
  CollaborationProject,
  Collaborator,
  Invitation,
  Meeting,
  MeetingInput,
  MeetingType,
  Team,
  TeamRole,
} from './collaborationTypes'
import CollaborationCalendar from './CollaborationCalendar'
import MeetingDetail from './MeetingDetail'
import './Collaboration.css'

type WorkspaceTab = 'overview' | 'meetings' | 'teams' | 'tasks' | 'calendar' | 'invitations'
type TeamDraft = { name: string; description: string; project_id: string; member_ids: string[]; member_roles: Record<string, TeamRole> }
type TaskDraft = {
  title: string
  description: string
  assigned_profile_id: string
  due_date: string
  priority: ActionPriority
  status: ActionStatus
  meeting_id: string
  project_id: string
}
type MeetingDraft = {
  title: string
  description: string
  project_id: string
  starts_at: string
  duration_minutes: number
  participant_ids: string[]
  meeting_type: MeetingType
}

const teamRoles: TeamRole[] = ['Team Leader', 'Developer', 'Designer', 'Researcher', 'Presenter', 'Tester', 'Other']
const meetingTypes: MeetingType[] = ['Project Discussion', 'Team Planning', 'Technical Review', 'Brainstorming', 'Interview Preparation', 'General Meeting']
const priorities: ActionPriority[] = ['Low', 'Medium', 'High', 'Urgent']
const actionStatuses: ActionStatus[] = ['To Do', 'In Progress', 'Completed', 'Blocked']
const apiTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

function localDateTimeValue(value: Date) {
  const local = new Date(value.getTime() - value.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}

function localDateKey(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
}

function taskDateWindow() {
  const todayDate = new Date()
  const weekEnd = new Date(todayDate)
  weekEnd.setDate(weekEnd.getDate() + 7)
  return { today: localDateKey(todayDate), weekEnd: localDateKey(weekEnd) }
}

function meetingDayLabels(meeting: Meeting) {
  const date = new Date(meeting.starts_at)
  return {
    day: date.toLocaleDateString(undefined, { day: '2-digit' }),
    month: date.toLocaleDateString(undefined, { month: 'short' }),
  }
}

function defaultMeetingDraft(type: MeetingType = 'Project Discussion'): MeetingDraft {
  const start = new Date()
  start.setMinutes(start.getMinutes() + 10, 0, 0)
  return {
    title: '',
    description: '',
    project_id: '',
    starts_at: localDateTimeValue(start),
    duration_minutes: 60,
    participant_ids: [],
    meeting_type: type,
  }
}

function meetingDraftFrom(meeting: Meeting): MeetingDraft {
  return {
    title: meeting.title,
    description: meeting.description,
    project_id: meeting.project_id ?? '',
    starts_at: localDateTimeValue(new Date(meeting.starts_at)),
    duration_minutes: meeting.duration_minutes,
    participant_ids: [...meeting.participant_ids],
    meeting_type: meeting.meeting_type,
  }
}

function taskDraftFrom(task?: ActionItem, meetingId = ''): TaskDraft {
  return {
    title: task?.title ?? '',
    description: task?.description ?? '',
    assigned_profile_id: task?.assigned_profile_id ?? '',
    due_date: task?.due_date ?? '',
    priority: task?.priority ?? 'Medium',
    status: task?.status ?? 'To Do',
    meeting_id: task?.meeting_id ?? meetingId,
    project_id: task?.project_id ?? '',
  }
}

function isSameLocalDay(left: string, right: Date) {
  const value = new Date(left)
  return value.getFullYear() === right.getFullYear()
    && value.getMonth() === right.getMonth()
    && value.getDate() === right.getDate()
}

function meetingTime(meeting: Meeting) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: meeting.timezone,
      timeZoneName: 'short',
    }).format(new Date(meeting.starts_at))
  } catch {
    return new Date(meeting.starts_at).toLocaleString()
  }
}

function isUpcoming(meeting: Meeting) {
  return meeting.status === 'scheduled' && new Date(meeting.starts_at).getTime() >= Date.now()
}

export default function MeetCollaboratePage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [tab, setTab] = useState<WorkspaceTab>('overview')
  const [meetings, setMeetings] = useState<Meeting[]>([])
  const [teams, setTeams] = useState<Team[]>([])
  const [projects, setProjects] = useState<CollaborationProject[]>([])
  const [collaborators, setCollaborators] = useState<Collaborator[]>([])
  const [tasks, setTasks] = useState<ActionItem[]>([])
  const [invitations, setInvitations] = useState<Invitation[]>([])
  const [notifications, setNotifications] = useState<CollaborationNotification[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [savingMeeting, setSavingMeeting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [meetingDraft, setMeetingDraft] = useState<MeetingDraft | null>(null)
  const [editingMeeting, setEditingMeeting] = useState<Meeting | null>(null)
  const [selectedMeetingId, setSelectedMeetingId] = useState('')
  const [teamDraft, setTeamDraft] = useState<TeamDraft | null>(null)
  const [editingTeam, setEditingTeam] = useState<Team | null>(null)
  const [taskDraft, setTaskDraft] = useState<TaskDraft | null>(null)
  const [editingTask, setEditingTask] = useState<ActionItem | null>(null)
  const [toast, setToast] = useState('')

  const loadWorkspace = useCallback(async () => {
    try {
      const [meetingData, teamData, projectData, people, actionData, invitationData, notificationData] = await Promise.all([
        getMeetings(),
        getTeams(),
        getProjects(),
        getCollaborators(),
        getActionItems(),
        getInvitations(),
        getNotifications(),
      ])
      setError('')
      setMeetings(meetingData)
      setTeams(teamData)
      setProjects(projectData)
      setCollaborators(people)
      setTasks(actionData)
      setInvitations(invitationData)
      setNotifications(notificationData)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not load the collaboration workspace.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => { void loadWorkspace() }, [loadWorkspace])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    const timer = window.setInterval(() => {
      getNotifications().then(setNotifications).catch(() => {
        setToast('Could not refresh notifications. Use Refresh to try again.')
      })
    }, 30000)
    return () => window.clearInterval(timer)
  }, [])

  const selectedMeeting = meetings.find((meeting) => meeting.id === selectedMeetingId) ?? null
  const upcomingMeetings = useMemo(() => meetings.filter(isUpcoming).sort((a, b) => a.starts_at.localeCompare(b.starts_at)), [meetings])
  const todayMeetings = upcomingMeetings.filter((meeting) => isSameLocalDay(meeting.starts_at, new Date()))
  const pastMeetings = meetings.filter((meeting) => !isUpcoming(meeting) && meeting.status !== 'cancelled')
    .sort((a, b) => b.starts_at.localeCompare(a.starts_at))
  const pendingInvitations = invitations.filter((invitation) => invitation.status === 'pending')
  const unreadNotifications = notifications.filter((item) => !item.read)
  const completedTasks = tasks.filter((task) => task.status === 'Completed').length
  const completionRate = tasks.length ? Math.round((completedTasks / tasks.length) * 100) : 0

  const refresh = () => {
    setError('')
    setRefreshing(true)
    void loadWorkspace()
  }

  const saveMeeting = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!meetingDraft) return
    setError('')
    setNotice('')
    const startsAt = new Date(meetingDraft.starts_at)
    if (Number.isNaN(startsAt.getTime()) || startsAt.getTime() <= Date.now()) {
      setError('Choose a future date and time for this meeting.')
      return
    }
    const input: MeetingInput = {
      title: meetingDraft.title.trim(),
      description: meetingDraft.description.trim(),
      project_id: meetingDraft.project_id || null,
      starts_at: startsAt.toISOString(),
      timezone: apiTimezone,
      duration_minutes: Number(meetingDraft.duration_minutes),
      participant_ids: meetingDraft.participant_ids,
      meeting_type: meetingDraft.meeting_type,
    }
    setSavingMeeting(true)
    try {
      const saved = editingMeeting
        ? await updateMeeting(editingMeeting.id, input)
        : await createMeeting(input)
      setMeetingDraft(null)
      setEditingMeeting(null)
      await loadWorkspace()
      setSelectedMeetingId(saved.id)
      setNotice(editingMeeting ? 'Meeting updated.' : 'Meeting scheduled. Share the Jitsi link with your participants.')
      setTab('meetings')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save this meeting.')
    } finally {
      setSavingMeeting(false)
    }
  }

  const openNewMeeting = (type: MeetingType = 'Project Discussion') => {
    setEditingMeeting(null)
    setMeetingDraft(defaultMeetingDraft(type))
    setError('')
  }

  const openMeetingEditor = (meeting: Meeting) => {
    setSelectedMeetingId('')
    setEditingMeeting(meeting)
    setMeetingDraft(meetingDraftFrom(meeting))
    setError('')
  }

  const handleCancelMeeting = async (meeting: Meeting) => {
    if (!window.confirm(`Cancel “${meeting.title}”? This keeps a cancellation record in meeting history.`)) return
    try {
      await cancelMeeting(meeting.id)
      await loadWorkspace()
      setSelectedMeetingId('')
      setNotice('Meeting cancelled. The history record was retained.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not cancel this meeting.')
    }
  }

  const openNewTeam = () => {
    setEditingTeam(null)
    setTeamDraft({ name: '', description: '', project_id: '', member_ids: [], member_roles: {} })
  }

  const openTeamEditor = (team: Team) => {
    setEditingTeam(team)
    setTeamDraft({
      name: team.name,
      description: team.description,
      project_id: team.project_id ?? '',
      member_ids: team.member_ids,
      member_roles: Object.fromEntries(team.members.map((member) => [member.id, teamRoles.includes(member.role as TeamRole) ? member.role as TeamRole : 'Other'])),
    })
  }

  const saveTeam = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!teamDraft) return
    setError('')
    try {
      if (editingTeam) {
        const updated = await updateTeam(editingTeam.id, {
          name: teamDraft.name.trim(),
          description: teamDraft.description.trim(),
          project_id: teamDraft.project_id || null,
          required_skills: projects.find((project) => project.id === teamDraft.project_id)?.required_skills ?? [],
        })
        for (const member of updated.members) {
          const role = teamDraft.member_roles[member.id]
          if (role && role !== member.role) await updateTeamMemberRole(updated.id, member.id, role)
        }
      } else {
        await createTeam({
          name: teamDraft.name.trim(),
          description: teamDraft.description.trim(),
          project_id: teamDraft.project_id || null,
          member_ids: teamDraft.member_ids,
          member_roles: teamDraft.member_roles,
          required_skills: projects.find((project) => project.id === teamDraft.project_id)?.required_skills ?? [],
        })
      }
      setTeamDraft(null)
      setEditingTeam(null)
      await loadWorkspace()
      setNotice(editingTeam ? 'Team details updated.' : 'Team created in the local guest workspace.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save the team.')
    }
  }

  const inviteToExistingTeam = async (teamId: string, profileId: string, role: TeamRole) => {
    try {
      await inviteToTeam(teamId, profileId, role)
      await loadWorkspace()
      setNotice('Guest simulation invitation added to the pending invitations list.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not create this invitation.')
    }
  }

  const handleInvitation = async (invitation: Invitation, accept: boolean) => {
    try {
      await updateInvitationStatus(invitation.id, accept)
      await loadWorkspace()
      setNotice(accept ? `${invitation.profile_name} added to ${invitation.team_name}.` : 'Invitation declined.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not update invitation status.')
    }
  }

  const handleMemberRemove = async (team: Team, memberId: string) => {
    try {
      await removeTeamMember(team.id, memberId)
      await loadWorkspace()
      setNotice('Team member removed.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not remove this member.')
    }
  }

  const handleRecommendedMemberAdd = async (teamId: string, profileId: string) => {
    try {
      await addTeamMember(teamId, profileId, 'Other')
      await loadWorkspace()
      setNotice('Recommended collaborator added to the team.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not add this collaborator.')
    }
  }

  const handleRoleChange = async (team: Team, memberId: string, role: TeamRole) => {
    try {
      await updateTeamMemberRole(team.id, memberId, role)
      await loadWorkspace()
      setNotice('Team role updated.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not update this role.')
    }
  }

  const handleCreateTask = (meetingId = '') => {
    setEditingTask(null)
    setTaskDraft(taskDraftFrom(undefined, meetingId))
  }

  const saveTask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!taskDraft) return
    setError('')
    const input = {
      title: taskDraft.title.trim(),
      description: taskDraft.description.trim(),
      assigned_profile_id: taskDraft.assigned_profile_id || null,
      due_date: taskDraft.due_date || null,
      priority: taskDraft.priority,
      status: taskDraft.status,
      meeting_id: taskDraft.meeting_id || null,
      project_id: taskDraft.project_id || null,
    }
    try {
      if (editingTask) await updateActionItem(editingTask.id, input)
      else await createActionItem(input)
      setTaskDraft(null)
      setEditingTask(null)
      await loadWorkspace()
      setNotice(editingTask ? 'Action item updated.' : 'Action item added to the tracker.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save this action item.')
    }
  }

  const handleTaskStatus = async (task: ActionItem, status: ActionStatus) => {
    try {
      await updateActionItem(task.id, { status })
      await loadWorkspace()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not update action status.')
    }
  }

  const handleTaskDelete = async (task: ActionItem) => {
    if (!window.confirm(`Delete “${task.title}”? This cannot be undone.`)) return
    try {
      await deleteActionItem(task.id)
      await loadWorkspace()
      setNotice('Action item deleted.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not delete the action item.')
    }
  }

  const navigateToTab = (next: WorkspaceTab) => {
    setTab(next)
    setSelectedMeetingId('')
  }

  const tabs: { id: WorkspaceTab; label: string; count?: number }[] = [
    { id: 'overview', label: 'Command Center' },
    { id: 'meetings', label: 'Meetings', count: upcomingMeetings.length },
    { id: 'teams', label: 'Teams', count: teams.length },
    { id: 'tasks', label: 'Action items', count: tasks.filter((task) => task.status !== 'Completed').length },
    { id: 'calendar', label: 'Calendar' },
    { id: 'invitations', label: 'Invitations', count: pendingInvitations.length },
  ]

  return (
    <div className="talent-module-page collaboration-page">
      <section className="talent-page-heading collaboration-page-heading">
        <div><p className="module-eyebrow"><UsersRound size={13} /> GUEST COLLABORATION WORKSPACE</p><h1>Meet & Collaborate</h1><p>Bring your team together with thoughtful meetings, clear ownership, and shared decisions.</p></div>
        <div className="collab-header-actions"><span className="data-source-pill"><span />Local guest workspace</span><button className="collab-primary-button" onClick={() => openNewMeeting()}><Plus size={15} /> Schedule meeting</button></div>
      </section>

      <section className="collab-provider-notice"><ShieldAlert size={16} /><span><strong>Jitsi Meet is external.</strong> Public rooms are available without payment, but Jitsi has its own availability and privacy policies. SkillMesh does not provide room access controls.</span></section>

      {error && <div className="collab-inline-error" role="alert"><AlertCircle size={16} />{error}<button onClick={() => setError('')} aria-label="Dismiss error"><X size={14} /></button></div>}
      {notice && <div className="collab-inline-success" role="status"><CheckCircle2 size={15} />{notice}<button onClick={() => setNotice('')} aria-label="Dismiss notification"><X size={14} /></button></div>}

      <nav className="collab-workspace-tabs" aria-label="Collaboration sections">
        {tabs.map((item) => <button key={item.id} className={tab === item.id ? 'collab-tab-active' : ''} onClick={() => navigateToTab(item.id)}>{item.label}{item.count !== undefined && <span>{item.count}</span>}</button>)}
        <button className="collab-refresh-button" onClick={refresh} disabled={refreshing} aria-label="Refresh collaboration data"><RefreshCw size={14} className={refreshing ? 'collab-spin' : ''} />Refresh</button>
      </nav>

      {loading ? <div className="collab-loading large-loading"><LoaderCircle size={21} className="collab-spin" />Loading collaboration workspace…</div>
        : tab === 'overview' ? <Overview
          upcoming={upcomingMeetings}
          today={todayMeetings}
          past={pastMeetings}
          teams={teams}
          projects={projects}
          tasks={tasks}
          pendingInvitations={pendingInvitations}
          notifications={notifications}
          unread={unreadNotifications.length}
          onNewMeeting={() => openNewMeeting()}
          onStartMeeting={() => {
            const draft = defaultMeetingDraft('General Meeting')
            setMeetingDraft({ ...draft, title: 'Quick team huddle' })
            setEditingMeeting(null)
          }}
          onNewTeam={openNewTeam}
          onOpenMeeting={setSelectedMeetingId}
          onOpenTab={navigateToTab}
          onOpenProjects={() => onNavigate('/project-matcher')}
          onOpenTask={() => navigateToTab('tasks')}
          onReadNotification={async (notification) => {
            try {
              await markNotificationRead(notification.id)
              await loadWorkspace()
            } catch (reason) {
              setError(reason instanceof Error ? reason.message : 'Could not mark notification as read.')
            }
          }}
        />
          : tab === 'meetings' ? <MeetingsWorkspace meetings={meetings} projects={projects} onOpenMeeting={setSelectedMeetingId} onSchedule={() => openNewMeeting()} />
            : tab === 'teams' ? <TeamsWorkspace teams={teams} projects={projects} collaborators={collaborators} onCreate={openNewTeam} onEdit={openTeamEditor} onInvite={inviteToExistingTeam} onAddRecommended={handleRecommendedMemberAdd} onRemoveMember={handleMemberRemove} onRoleChange={handleRoleChange} />
              : tab === 'tasks' ? <TasksWorkspace tasks={tasks} collaborators={collaborators} onCreate={() => handleCreateTask()} onEdit={(task) => { setEditingTask(task); setTaskDraft(taskDraftFrom(task)) }} onStatus={handleTaskStatus} onDelete={handleTaskDelete} completionRate={completionRate} />
                : tab === 'calendar' ? <CollaborationCalendar onOpenMeeting={setSelectedMeetingId} />
                  : <InvitationsWorkspace invitations={invitations} notifications={notifications} onRespond={handleInvitation} onRead={async (notification) => {
                    try {
                      await markNotificationRead(notification.id)
                      await loadWorkspace()
                    } catch (reason) {
                      setError(reason instanceof Error ? reason.message : 'Could not mark notification as read.')
                    }
                  }} />}

      {selectedMeeting && <MeetingDetail
        meeting={selectedMeeting}
        collaborators={collaborators}
        onClose={() => setSelectedMeetingId('')}
        onEdit={openMeetingEditor}
        onCancel={handleCancelMeeting}
        onCreateAction={(meeting) => handleCreateTask(meeting.id)}
        onChanged={() => { void loadWorkspace() }}
      />}
      {meetingDraft && <MeetingForm
        draft={meetingDraft}
        setDraft={setMeetingDraft}
        projects={projects}
        collaborators={collaborators}
        editing={Boolean(editingMeeting)}
        saving={savingMeeting}
        onSubmit={saveMeeting}
        onClose={() => { setMeetingDraft(null); setEditingMeeting(null) }}
      />}
      {teamDraft && <TeamForm
        draft={teamDraft}
        setDraft={setTeamDraft}
        projects={projects}
        collaborators={collaborators}
        editing={Boolean(editingTeam)}
        onSubmit={saveTeam}
        onClose={() => { setTeamDraft(null); setEditingTeam(null) }}
      />}
      {taskDraft && <ActionItemForm
        draft={taskDraft}
        setDraft={setTaskDraft}
        meetings={meetings}
        projects={projects}
        collaborators={collaborators}
        editing={Boolean(editingTask)}
        onSubmit={saveTask}
        onClose={() => { setTaskDraft(null); setEditingTask(null) }}
      />}
      {toast && <div className="collab-toast" role="status"><Check size={14} />{toast}<button onClick={() => setToast('')} aria-label="Dismiss toast"><X size={13} /></button></div>}
    </div>
  )
}

function Overview({
  upcoming, today, past, teams, projects, tasks, pendingInvitations, notifications, unread,
  onNewMeeting, onStartMeeting, onNewTeam, onOpenMeeting, onOpenTab, onOpenProjects, onOpenTask, onReadNotification,
}: {
  upcoming: Meeting[]
  today: Meeting[]
  past: Meeting[]
  teams: Team[]
  projects: CollaborationProject[]
  tasks: ActionItem[]
  pendingInvitations: Invitation[]
  notifications: CollaborationNotification[]
  unread: number
  onNewMeeting: () => void
  onStartMeeting: () => void
  onNewTeam: () => void
  onOpenMeeting: (id: string) => void
  onOpenTab: (tab: WorkspaceTab) => void
  onOpenProjects: () => void
  onOpenTask: () => void
  onReadNotification: (notification: CollaborationNotification) => void
}) {
  const activeTasks = tasks.filter((task) => task.status !== 'Completed')
  const overdue = activeTasks.filter((task) => task.due_date && task.due_date < new Date().toISOString().slice(0, 10))
  const quickActions = [
    { title: 'Schedule meeting', note: 'Set a time and agenda', icon: CalendarClock, onClick: onNewMeeting },
    { title: 'Create a team', note: 'Add people and roles', icon: UsersRound, onClick: onNewTeam },
    { title: 'Start a meeting', note: 'Create a Jitsi room', icon: Video, onClick: onStartMeeting },
    { title: 'View projects', note: 'Open project matcher', icon: Target, onClick: onOpenProjects },
    { title: 'Manage tasks', note: 'Track action items', icon: CheckCircle2, onClick: onOpenTask },
  ]

  return (
    <div className="collab-overview">
      <section className="collab-welcome-hero">
        <div className="collab-hero-copy"><p className="collab-eyebrow"><span className="collab-eyebrow-line" /> YOUR TEAM, IN SYNC</p><h2>Make great work<br />happen <span>together.</span></h2><p>One place to meet, make decisions, and keep every next step moving.</p><div className="collab-hero-actions"><button className="collab-primary-button" onClick={onNewMeeting}><CalendarClock size={15} /> Schedule a meeting</button><button className="collab-hero-secondary" onClick={onOpenProjects}>Find collaborators <ArrowRight size={14} /></button></div></div>
        <div className="collab-hero-orbit" aria-hidden="true"><span className="orbit-ring ring-large" /><span className="orbit-ring ring-small" /><span className="orbit-core"><UsersRound size={27} /></span><span className="orbit-person person-a">AP</span><span className="orbit-person person-b">MS</span><span className="orbit-person person-c">RD</span><span className="orbit-link line-a" /><span className="orbit-link line-b" /><span className="orbit-link line-c" /></div>
        <span className="collab-hero-footer"><i /> LOCAL GUEST WORKSPACE · NO ACCOUNT REQUIRED</span>
      </section>

      <section className="collab-metric-grid">
        <MetricCard icon={CalendarDays} label="Upcoming meetings" value={upcoming.length} note={`${today.length} scheduled today`} tone="cyan" onClick={() => onOpenTab('meetings')} />
        <MetricCard icon={Target} label="Active projects" value={projects.length} note="Project briefs in workspace" tone="violet" onClick={onOpenProjects} />
        <MetricCard icon={UsersRound} label="My teams" value={teams.length} note="Local collaboration crews" tone="blue" onClick={() => onOpenTab('teams')} />
        <MetricCard icon={Bell} label="Pending invitations" value={pendingInvitations.length} note={unread ? `${unread} unread notifications` : 'Guest simulation only'} tone="amber" onClick={() => onOpenTab('invitations')} />
      </section>

      <section className="collab-panel panel">
        <div className="collab-panel-heading"><div><p className="collab-eyebrow">MAKE YOUR NEXT MOVE</p><h2>Quick actions</h2></div><span>Real actions · saved locally</span></div>
        <div className="collab-quick-actions">{quickActions.map((action) => {
          const Icon = action.icon
          return <button key={action.title} onClick={action.onClick}><span><Icon size={17} /></span><strong>{action.title}</strong><small>{action.note}</small><ArrowRight size={14} className="quick-chevron" /></button>
        })}</div>
      </section>

      <section className="collab-overview-two-col">
        <div className="panel collab-panel meeting-overview-panel">
          <div className="collab-panel-heading"><div><p className="collab-eyebrow">UP NEXT</p><h2>Today’s meetings</h2></div><button className="collab-text-button" onClick={() => onOpenTab('meetings')}>All meetings <ArrowRight size={13} /></button></div>
          {today.length ? <MeetingList meetings={today.slice(0, 3)} onOpen={onOpenMeeting} /> : <div className="collab-empty"><CalendarClock size={21} /><strong>Your day is open</strong><span>No meetings scheduled today. Plan a focused team session when you’re ready.</span><button className="collab-text-button" onClick={onNewMeeting}>Schedule a meeting <ArrowRight size={13} /></button></div>}
          {upcoming.length > today.length && <div className="upcoming-preview"><span>Next scheduled</span><button onClick={() => onOpenMeeting(upcoming.find((meeting) => !isSameLocalDay(meeting.starts_at, new Date()))?.id ?? '')}>{upcoming.find((meeting) => !isSameLocalDay(meeting.starts_at, new Date()))?.title ?? 'View upcoming meetings'}<ArrowRight size={13} /></button></div>}
        </div>

        <div className="panel collab-panel collab-activity-panel">
          <div className="collab-panel-heading"><div><p className="collab-eyebrow">WORKSPACE FEED</p><h2>Recent activity</h2></div><span className="activity-live-tag"><i /> Polling every 30 sec</span></div>
          {notifications.length ? <div className="collab-activity-list">{notifications.slice(0, 5).map((notification) => <article className={notification.read ? '' : 'activity-unread'} key={notification.id}><span className="activity-icon"><Activity size={14} /></span><div><strong>{notification.title}</strong><p>{notification.message}</p><small>{new Date(notification.created_at).toLocaleString()}</small></div>{!notification.read && <button aria-label={`Mark ${notification.title} as read`} onClick={() => onReadNotification(notification)}><Check size={13} /></button>}</article>)}</div> : <div className="collab-empty compact-empty"><Activity size={19} /><strong>No activity recorded yet</strong><span>Meeting, task, and invitation updates will appear here.</span></div>}
        </div>
      </section>

      <section className="collab-overview-two-col">
        <div className="panel collab-panel">
          <div className="collab-panel-heading"><div><p className="collab-eyebrow">TEAM SPACE</p><h2>My teams</h2></div><button className="collab-text-button" onClick={() => onOpenTab('teams')}>Manage teams <ArrowRight size={13} /></button></div>
          {teams.length ? <div className="overview-team-list">{teams.slice(0, 3).map((team) => <button key={team.id} onClick={() => onOpenTab('teams')}><span className="team-mini-icon"><UsersRound size={15} /></span><span><strong>{team.name}</strong><small>{team.members.length} members · {team.project_title ?? 'No linked project'}</small></span><ArrowRight size={14} /></button>)}</div> : <div className="collab-empty compact-empty"><UsersRound size={19} /><strong>No teams yet</strong><span>Build a local guest team from demo talent profiles.</span><button className="collab-text-button" onClick={onNewTeam}>Create your first team <ArrowRight size={13} /></button></div>}
        </div>

        <div className="panel collab-panel task-overview-panel">
          <div className="collab-panel-heading"><div><p className="collab-eyebrow">FOLLOW THROUGH</p><h2>Action items</h2></div><button className="collab-text-button" onClick={() => onOpenTab('tasks')}>Manage tasks <ArrowRight size={13} /></button></div>
          <div className="task-progress-heading"><span>{tasks.filter((task) => task.status === 'Completed').length} of {tasks.length} complete</span><strong>{tasks.length ? `${Math.round((tasks.filter((task) => task.status === 'Completed').length / tasks.length) * 100)}%` : '—'}</strong></div>
          <div className="task-progress-track"><span style={{ width: `${tasks.length ? Math.round((tasks.filter((task) => task.status === 'Completed').length / tasks.length) * 100) : 0}%` }} /></div>
          {overdue.length > 0 && <p className="overdue-banner"><CircleAlert size={14} /> {overdue.length} overdue {overdue.length === 1 ? 'task' : 'tasks'} need attention</p>}
          {activeTasks.length ? <div className="overview-task-list">{activeTasks.slice(0, 3).map((task) => <button key={task.id} onClick={() => onOpenTab('tasks')}><span className={`priority-mark priority-${task.priority.toLowerCase()}`} /><span><strong>{task.title}</strong><small>{task.assigned_member_name?.replace(/^Demo\s+/, '') ?? 'Unassigned'} · {task.due_date ? `Due ${task.due_date}` : 'No due date'}</small></span><ArrowRight size={13} /></button>)}</div> : <div className="collab-empty compact-empty"><CheckCircle2 size={18} /><strong>No open action items</strong><span>Capture the next step from any meeting.</span></div>}
        </div>
      </section>

      {past.length > 0 && <section className="panel collab-panel recent-meetings-panel"><div className="collab-panel-heading"><div><p className="collab-eyebrow">MEETING HISTORY</p><h2>Recently completed</h2></div><button className="collab-text-button" onClick={() => onOpenTab('meetings')}>View history <ArrowRight size={13} /></button></div><MeetingList meetings={past.slice(0, 3)} onOpen={onOpenMeeting} /></section>}
    </div>
  )
}

function MetricCard({ icon: Icon, label, value, note, tone, onClick }: { icon: typeof CalendarDays; label: string; value: number; note: string; tone: string; onClick: () => void }) {
  return <button className={`collab-metric-card metric-${tone}`} onClick={onClick}><span className="metric-icon"><Icon size={17} /></span><span className="metric-label">{label}</span><strong>{value}</strong><small>{note}</small><ArrowRight size={14} className="metric-arrow" /></button>
}

function MeetingList({ meetings, onOpen }: { meetings: Meeting[]; onOpen: (id: string) => void }) {
  return <div className="meeting-list">{meetings.map((meeting) => {
    const date = meetingDayLabels(meeting)
    return <button className="meeting-list-card" key={meeting.id} onClick={() => onOpen(meeting.id)}>
    <span className="meeting-date-tile"><CalendarDays size={14} /><strong>{date.day}</strong><small>{date.month}</small></span>
    <span className="meeting-list-copy"><strong>{meeting.title}</strong><small>{meeting.project_title ? `${meeting.project_title} · ` : ''}{meeting.meeting_type}</small><span><Clock3 size={12} />{meetingTime(meeting)} · {meeting.duration_minutes} min</span></span>
    <span className={`meeting-status status-${meeting.status}`}>{meeting.status === 'scheduled' ? 'Scheduled' : meeting.status}</span><ArrowRight size={14} className="meeting-list-arrow" />
  </button>
  })}</div>
}

function MeetingsWorkspace({ meetings, projects, onOpenMeeting, onSchedule }: { meetings: Meeting[]; projects: CollaborationProject[]; onOpenMeeting: (id: string) => void; onSchedule: () => void }) {
  const [projectFilter, setProjectFilter] = useState('')
  const [period, setPeriod] = useState<'all' | 'upcoming' | 'today' | 'past' | 'cancelled'>('all')
  const filtered = meetings.filter((meeting) => {
    if (projectFilter && meeting.project_id !== projectFilter) return false
    if (period === 'upcoming') return isUpcoming(meeting) && !isSameLocalDay(meeting.starts_at, new Date())
    if (period === 'today') return isUpcoming(meeting) && isSameLocalDay(meeting.starts_at, new Date())
    if (period === 'past') return !isUpcoming(meeting) && meeting.status !== 'cancelled'
    if (period === 'cancelled') return meeting.status === 'cancelled'
    return true
  }).sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  return <section className="collab-panel panel meetings-workspace">
    <div className="collab-panel-heading"><div><p className="collab-eyebrow">SCHEDULE & HISTORY</p><h2>Meetings</h2></div><button className="collab-primary-button" onClick={onSchedule}><Plus size={14} /> Schedule meeting</button></div>
    <div className="meeting-filter-row"><div className="collab-filter-tabs">{(['all', 'upcoming', 'today', 'past', 'cancelled'] as const).map((value) => <button key={value} className={period === value ? 'filter-active' : ''} onClick={() => setPeriod(value)}>{value[0].toUpperCase() + value.slice(1)}</button>)}</div><select aria-label="Filter meetings by project" value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)}><option value="">All projects</option>{projects.map((project) => <option value={project.id} key={project.id}>{project.title}</option>)}</select></div>
    {filtered.length ? <MeetingList meetings={filtered} onOpen={onOpenMeeting} /> : <div className="collab-empty"><CalendarClock size={23} /><strong>No meetings in this view</strong><span>Schedule a future meeting with participants, a project context, and an agenda.</span><button className="collab-primary-button" onClick={onSchedule}><Plus size={14} /> Schedule meeting</button></div>}
  </section>
}

function TeamsWorkspace({
  teams, projects, collaborators, onCreate, onEdit, onInvite, onAddRecommended, onRemoveMember, onRoleChange,
}: {
  teams: Team[]
  projects: CollaborationProject[]
  collaborators: Collaborator[]
  onCreate: () => void
  onEdit: (team: Team) => void
  onInvite: (teamId: string, profileId: string, role: TeamRole) => void
  onAddRecommended: (teamId: string, profileId: string) => void
  onRemoveMember: (team: Team, memberId: string) => void
  onRoleChange: (team: Team, memberId: string, role: TeamRole) => void
}) {
  return <section className="teams-workspace">
    <div className="collab-panel-heading"><div><p className="collab-eyebrow">LOCAL GUEST CREWS</p><h2>Team management</h2><p className="collab-section-description">Manage roles and skill coverage. Invitations simulate guest collaboration using demo profiles only.</p></div><button className="collab-primary-button" onClick={onCreate}><Plus size={14} /> Create team</button></div>
    {teams.length ? <div className="teams-card-grid">{teams.map((team) => <TeamCard key={team.id} team={team} projects={projects} collaborators={collaborators} onEdit={() => onEdit(team)} onInvite={onInvite} onAddRecommended={onAddRecommended} onRemoveMember={(memberId) => onRemoveMember(team, memberId)} onRoleChange={(memberId, role) => onRoleChange(team, memberId, role)} />)}</div>
      : <div className="panel collab-empty"><UsersRound size={23} /><strong>Start with a small, complementary team</strong><span>Choose demo talent, assign roles, and connect your crew to a project brief.</span><button className="collab-primary-button" onClick={onCreate}><Plus size={14} /> Create your first team</button></div>}
  </section>
}

function TeamCard({ team, projects, collaborators, onEdit, onInvite, onAddRecommended, onRemoveMember, onRoleChange }: {
  team: Team
  projects: CollaborationProject[]
  collaborators: Collaborator[]
  onEdit: () => void
  onInvite: (teamId: string, profileId: string, role: TeamRole) => void
  onAddRecommended: (teamId: string, profileId: string) => void
  onRemoveMember: (memberId: string) => void
  onRoleChange: (memberId: string, role: TeamRole) => void
}) {
  const [inviteProfileId, setInviteProfileId] = useState('')
  const [inviteRole, setInviteRole] = useState<TeamRole>('Other')
  const [suggestions, setSuggestions] = useState<{ id: string; name: string; department: string; skills_contributed: { name: string }[] }[]>([])
  const [loadingSuggestions, setLoadingSuggestions] = useState(false)
  const [error, setError] = useState('')
  const availablePeople = collaborators.filter((profile) => !team.member_ids.includes(profile.id))
  const project = projects.find((item) => item.id === team.project_id)

  const loadSuggestions = async () => {
    if (!team.member_ids.length) return
    setLoadingSuggestions(true)
    setError('')
    try {
      const analysis = await analyzeTeam({ member_ids: team.member_ids, required_skills: team.required_skills })
      setSuggestions(analysis.recommended_additional_members ?? [])
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not load team recommendations.')
    } finally {
      setLoadingSuggestions(false)
    }
  }

  return <article className="panel team-management-card">
    <header className="team-card-header"><span className="team-card-emblem"><UsersRound size={17} /></span><div><p className="collab-eyebrow">{team.is_demo ? 'DEMO TEAM' : 'GUEST WORKSPACE'}</p><h3>{team.name}</h3><span>{team.project_title ?? 'No linked project'} · Created {new Date(team.created_at).toLocaleDateString()}</span></div><button className="icon-action" aria-label={`Edit ${team.name}`} onClick={onEdit}><FileText size={14} /></button></header>
    <p className="team-card-description">{team.description || 'No team description.'}</p>
    <div className="team-coverage-summary">
      <div><span>Members</span><strong>{team.members.length}</strong></div>
      <div><span>Skill coverage</span><strong>{team.skill_analysis ? `${team.skill_analysis.skill_coverage_percentage}%` : '—'}</strong></div>
      <div><span>Balance</span><strong>{team.skill_analysis ? `${team.skill_analysis.balance_score}%` : '—'}</strong></div>
      <div><span>Required skills</span><strong>{team.required_skills.length}</strong></div>
    </div>
    {team.required_skills.length > 0 && <div className="team-required-tags">{team.required_skills.map((skill) => {
      const available = team.skill_analysis?.covered_skills.includes(skill.name)
      return <span className={available ? 'skill-covered' : 'skill-missing'} key={skill.name}>{available ? <Check size={11} /> : <AlertCircle size={11} />}{skill.name}</span>
    })}</div>}
    <div className="team-members-section"><div className="team-section-label"><strong>Team roster</strong><span>{team.members.length} collaborators</span></div>
      {team.members.map((member, index) => <div className="team-member-row" key={member.id}>
        <span className={`collab-avatar avatar-tone-${index % 5}`}>{member.name.replace(/^Demo\s+/, '').split(' ').map((word) => word[0]).slice(0, 2).join('')}</span>
        <span className="team-member-copy"><strong>{member.name.replace(/^Demo\s+/, '')}</strong><small>{member.department} · {member.skills.slice(0, 3).map((skill) => skill.name).join(' · ') || 'Skills not listed'}</small></span>
        <select aria-label={`${member.name} role`} value={teamRoles.includes(member.role as TeamRole) ? member.role : 'Other'} onChange={(event) => onRoleChange(member.id, event.target.value as TeamRole)}>{teamRoles.map((role) => <option key={role}>{role}</option>)}</select>
        <button className="icon-action danger-action" aria-label={`Remove ${member.name} from ${team.name}`} onClick={() => onRemoveMember(member.id)}><X size={14} /></button>
      </div>)}
    </div>
    <div className="team-card-actions"><button className="collab-secondary-button" onClick={onEdit}>Edit team</button><button className="collab-secondary-button" disabled={loadingSuggestions || !team.required_skills.length} onClick={() => void loadSuggestions()}>{loadingSuggestions ? <LoaderCircle size={14} className="collab-spin" /> : <Sparkles size={14} />} Find complementary talent</button></div>
    {error && <p className="team-card-error" role="alert">{error}</p>}
    {suggestions.length > 0 && <div className="team-recommendations"><div className="team-section-label"><strong>Recommended additions</strong><span>Skill coverage suggestions</span></div>{suggestions.slice(0, 3).map((profile) => <div className="team-recommendation-row" key={profile.id}><span><strong>{profile.name.replace(/^Demo\s+/, '')}</strong><small>{profile.department} · {profile.skills_contributed.map((skill) => skill.name).join(' · ') || 'Complementary skills'}</small></span><button className="collab-text-button" onClick={() => onAddRecommended(team.id, profile.id)}>Add to team <Plus size={13} /></button></div>)}</div>}
    <div className="team-invite-row"><select aria-label={`Choose a demo profile to invite to ${team.name}`} value={inviteProfileId} onChange={(event) => setInviteProfileId(event.target.value)}><option value="">Invite a demo profile…</option>{availablePeople.map((profile) => <option value={profile.id} key={profile.id}>{profile.name.replace(/^Demo\s+/, '')}</option>)}</select><select aria-label="Invitation role" value={inviteRole} onChange={(event) => setInviteRole(event.target.value as TeamRole)}>{teamRoles.map((role) => <option key={role}>{role}</option>)}</select><button className="collab-primary-button" disabled={!inviteProfileId} onClick={() => { onInvite(team.id, inviteProfileId, inviteRole); setInviteProfileId('') }}><Plus size={13} /> Invite</button></div>
    <p className="team-invite-note">Guest invites are simulated locally; private invitations require a signed-in identity.</p>
    {project && <p className="team-linked-project"><Target size={12} /> Linked to {project.title}</p>}
  </article>
}

function InvitationsWorkspace({ invitations, notifications, onRespond, onRead }: {
  invitations: Invitation[]
  notifications: CollaborationNotification[]
  onRespond: (invitation: Invitation, accept: boolean) => void
  onRead: (notification: CollaborationNotification) => void
}) {
  const [filter, setFilter] = useState<'pending' | 'all'>('pending')
  const visible = filter === 'pending' ? invitations.filter((invitation) => invitation.status === 'pending') : invitations
  return <div className="invitation-workspace">
    <section className="panel collab-panel">
      <div className="collab-panel-heading"><div><p className="collab-eyebrow">GUEST SIMULATION</p><h2>Team invitations</h2></div><div className="collab-filter-tabs">{(['pending', 'all'] as const).map((value) => <button key={value} className={filter === value ? 'filter-active' : ''} onClick={() => setFilter(value)}>{value === 'all' ? 'All invitations' : 'Pending'}</button>)}</div></div>
      <div className="invitation-privacy-note"><ShieldAlert size={15} /><span>These invitations are simulated against demo profiles in this local workspace. Sending private invitations requires authenticated accounts, which are not enabled.</span></div>
      {visible.length ? <div className="invitation-list">{visible.map((invitation) => <article className="invitation-card" key={invitation.id}><span className="invitation-avatar"><UsersRound size={17} /></span><div><strong>{invitation.profile_name.replace(/^Demo\s+/, '')}</strong><p>Invited to <b>{invitation.team_name}</b> as {invitation.role}</p><small>{new Date(invitation.created_at).toLocaleString()}</small></div><span className={`invitation-status invitation-${invitation.status}`}>{invitation.status}</span>{invitation.status === 'pending' && <div className="invitation-actions"><button className="collab-secondary-button" onClick={() => onRespond(invitation, false)}>Decline</button><button className="collab-primary-button" onClick={() => onRespond(invitation, true)}><Check size={13} /> Accept</button></div>}</article>)}</div> : <div className="collab-empty"><Bell size={22} /><strong>{filter === 'pending' ? 'No pending invitations' : 'No invitations yet'}</strong><span>Invite demo collaborators from any team card to try the workflow.</span></div>}
    </section>
    <section className="panel collab-panel notification-panel">
      <div className="collab-panel-heading"><div><p className="collab-eyebrow">UPDATES</p><h2>Notifications</h2></div><span>Polling every 30 seconds</span></div>
      {notifications.length ? <div className="collab-activity-list">{notifications.map((item) => <article className={item.read ? '' : 'activity-unread'} key={item.id}><span className="activity-icon"><Activity size={14} /></span><div><strong>{item.title}</strong><p>{item.message}</p><small>{new Date(item.created_at).toLocaleString()}</small></div>{!item.read && <button onClick={() => onRead(item)} aria-label={`Mark ${item.title} as read`}><Check size={13} /></button>}</article>)}</div> : <div className="collab-empty compact-empty"><Bell size={18} /><strong>All caught up</strong><span>Workspace notifications will appear here.</span></div>}
    </section>
  </div>
}

function MeetingForm({ draft, setDraft, projects, collaborators, editing, saving, onSubmit, onClose }: {
  draft: MeetingDraft
  setDraft: (value: MeetingDraft) => void
  projects: CollaborationProject[]
  collaborators: Collaborator[]
  editing: boolean
  saving: boolean
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onClose: () => void
}) {
  const [minDateTime] = useState(() => localDateTimeValue(new Date()))
  const update = <K extends keyof MeetingDraft>(key: K, value: MeetingDraft[K]) => setDraft({ ...draft, [key]: value })
  const toggleParticipant = (id: string) => update('participant_ids', draft.participant_ids.includes(id)
    ? draft.participant_ids.filter((current) => current !== id)
    : [...draft.participant_ids, id])
  return <Modal title={editing ? 'Edit meeting' : 'Schedule a meeting'} eyebrow="MEETING SCHEDULER" onClose={onClose}>
    <form className="collab-form" onSubmit={onSubmit}>
      <label>Meeting title<input required minLength={3} maxLength={200} value={draft.title} onChange={(event) => update('title', event.target.value)} placeholder="e.g. Sprint planning" /></label>
      <label>Description<textarea rows={3} maxLength={3000} value={draft.description} onChange={(event) => update('description', event.target.value)} placeholder="Purpose, context, or expected outcome" /></label>
      <div className="collab-form-two-col">
        <label>Meeting type<select value={draft.meeting_type} onChange={(event) => update('meeting_type', event.target.value as MeetingType)}>
          {meetingTypes.map((type) => <option key={`meeting-type-${type}`} value={type}>{type}</option>)}
        </select></label>
        <label>Related project<select value={draft.project_id} onChange={(event) => update('project_id', event.target.value)}>
          <option value="">No project</option>{projects.map((project) => <option value={project.id} key={`project-${project.id}`}>{project.title}</option>)}
        </select></label>
      </div>
      <div className="collab-form-two-col">
        <label>Date and start time<input type="datetime-local" required min={minDateTime} value={draft.starts_at} onChange={(event) => update('starts_at', event.target.value)} /></label>
        <label>Duration<select value={draft.duration_minutes} onChange={(event) => update('duration_minutes', Number(event.target.value))}>
          {[15, 30, 45, 60, 90, 120, 180, 240].map((minutes) => <option key={`meeting-duration-${minutes}`} value={minutes}>{minutes < 60 ? `${minutes} minutes` : `${minutes / 60} hour${minutes > 60 ? 's' : ''}`}</option>)}
        </select></label>
      </div>
      <div className="timezone-info"><Clock3 size={14} /><span>Timezone: <strong>{apiTimezone}</strong> · times are stored in UTC and displayed in this timezone.</span></div>
      <fieldset className="collab-participant-picker"><legend>Participants <small>Demo profiles only · optional</small></legend><div>{collaborators.map((profile) => <label key={profile.id}><input type="checkbox" checked={draft.participant_ids.includes(profile.id)} onChange={() => toggleParticipant(profile.id)} /><span><strong>{profile.name.replace(/^Demo\s+/, '')}</strong><small>{profile.department} · {profile.academic_year}</small></span></label>)}</div>{!collaborators.length && <p>No demo profiles available.</p>}</fieldset>
      <p className="collab-form-footnote"><ExternalLink size={13} /> A unique Jitsi room link will be generated. The public Jitsi service has separate availability and privacy terms.</p>
      <div className="collab-modal-actions"><button type="button" className="collab-secondary-button" onClick={onClose}>Cancel</button><button className="collab-primary-button" disabled={saving}>{saving ? <LoaderCircle size={14} className="collab-spin" /> : <CalendarClock size={14} />}{editing ? 'Save changes' : 'Schedule meeting'}</button></div>
    </form>
  </Modal>
}

function TeamForm({ draft, setDraft, projects, collaborators, editing, onSubmit, onClose }: {
  draft: TeamDraft
  setDraft: (value: TeamDraft) => void
  projects: CollaborationProject[]
  collaborators: Collaborator[]
  editing: boolean
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onClose: () => void
}) {
  const toggleMember = (profileId: string) => {
    if (draft.member_ids.includes(profileId)) {
      const memberIds = draft.member_ids.filter((id) => id !== profileId)
      const memberRoles = { ...draft.member_roles }
      delete memberRoles[profileId]
      setDraft({ ...draft, member_ids: memberIds, member_roles: memberRoles })
      return
    }
    if (draft.member_ids.length >= 10) return
    const role: TeamRole = draft.member_ids.length === 0 ? 'Team Leader' : 'Other'
    setDraft({ ...draft, member_ids: [...draft.member_ids, profileId], member_roles: { ...draft.member_roles, [profileId]: role } })
  }
  return <Modal title={editing ? 'Edit team details' : 'Create a team'} eyebrow="TEAM WORKSPACE" onClose={onClose}>
    <form className="collab-form" onSubmit={onSubmit}>
      <label>Team name<input required minLength={2} maxLength={200} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="e.g. Campus Insight Crew" /></label>
      <label>Description<textarea rows={3} maxLength={2000} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} placeholder="What is this team working on?" /></label>
      <label>Related project<select value={draft.project_id} onChange={(event) => setDraft({ ...draft, project_id: event.target.value })}><option value="">No linked project</option>{projects.map((project) => <option value={project.id} key={project.id}>{project.title}</option>)}</select></label>
      {!editing && <fieldset className="collab-participant-picker"><legend>Team members <small>{draft.member_ids.length}/10 · demo profiles</small></legend><div>{collaborators.map((profile) => {
        const selected = draft.member_ids.includes(profile.id)
        return <div className="team-form-member" key={profile.id}><label><input type="checkbox" checked={selected} onChange={() => toggleMember(profile.id)} /><span><strong>{profile.name.replace(/^Demo\s+/, '')}</strong><small>{profile.department} · {profile.skills.slice(0, 2).map((skill) => skill.name).join(' · ')}</small></span></label>{selected && <select aria-label={`${profile.name} team role`} value={draft.member_roles[profile.id] ?? 'Other'} onChange={(event) => setDraft({ ...draft, member_roles: { ...draft.member_roles, [profile.id]: event.target.value as TeamRole } })}>{teamRoles.map((role) => <option key={role}>{role}</option>)}</select>}</div>
      })}</div>{!collaborators.length && <p>No demo profiles available.</p>}</fieldset>}
      {editing && <p className="collab-form-footnote"><UsersRound size={13} /> Manage member roles and remove members directly from the team roster after saving.</p>}
      <p className="collab-form-footnote"><ShieldAlert size={13} /> This guest workspace is stored in the local database. No private student data is exposed.</p>
      <div className="collab-modal-actions"><button type="button" className="collab-secondary-button" onClick={onClose}>Cancel</button><button className="collab-primary-button">{editing ? 'Save team' : 'Create team'}</button></div>
    </form>
  </Modal>
}

function TasksWorkspace({ tasks, collaborators, onCreate, onEdit, onStatus, onDelete, completionRate }: {
  tasks: ActionItem[]
  collaborators: Collaborator[]
  onCreate: () => void
  onEdit: (task: ActionItem) => void
  onStatus: (task: ActionItem, status: ActionStatus) => void
  onDelete: (task: ActionItem) => void
  completionRate: number
}) {
  const [priorityFilter, setPriorityFilter] = useState('')
  const [memberFilter, setMemberFilter] = useState('')
  const [dateFilter, setDateFilter] = useState<'all' | 'overdue' | 'this-week'>('all')
  const { today, weekEnd: weekEndValue } = taskDateWindow()
  const visible = tasks.filter((task) => {
    if (priorityFilter && task.priority !== priorityFilter) return false
    if (memberFilter && task.assigned_profile_id !== memberFilter) return false
    if (dateFilter === 'overdue' && !(task.due_date && task.due_date < today && task.status !== 'Completed')) return false
    if (dateFilter === 'this-week' && !(task.due_date && task.due_date >= today && task.due_date <= weekEndValue)) return false
    return true
  })
  const overdueCount = tasks.filter((task) => task.due_date && task.due_date < today && task.status !== 'Completed').length
  return <section className="panel collab-panel action-items-workspace">
    <div className="collab-panel-heading"><div><p className="collab-eyebrow">OWNERSHIP & FOLLOW-THROUGH</p><h2>Action item tracker</h2><p className="collab-section-description">Capture tasks from meetings, assign an owner, and keep due dates visible.</p></div><button className="collab-primary-button" onClick={onCreate}><Plus size={14} /> New action item</button></div>
    <div className="action-progress-card"><div><span>Overall completion</span><strong>{completionRate}%</strong></div><div className="task-progress-track"><span style={{ width: `${completionRate}%` }} /></div><small>{tasks.filter((task) => task.status === 'Completed').length} completed of {tasks.length} total</small><span className="overdue-summary">{overdueCount ? <><CircleAlert size={13} /> {overdueCount} overdue</> : <><CheckCircle2 size={13} /> No overdue tasks</>}</span></div>
    <div className="task-filter-row"><label><Search size={14} /><select aria-label="Filter by priority" value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)}><option value="">All priorities</option>{priorities.map((priority) => <option key={priority}>{priority}</option>)}</select></label><label><UsersRound size={14} /><select aria-label="Filter by assigned member" value={memberFilter} onChange={(event) => setMemberFilter(event.target.value)}><option value="">All members</option>{collaborators.map((profile) => <option value={profile.id} key={profile.id}>{profile.name.replace(/^Demo\s+/, '')}</option>)}</select></label><div className="collab-filter-tabs">{(['all', 'overdue', 'this-week'] as const).map((value) => <button key={value} className={dateFilter === value ? 'filter-active' : ''} onClick={() => setDateFilter(value)}>{value === 'all' ? 'Any date' : value === 'overdue' ? 'Overdue' : 'Next 7 days'}</button>)}</div></div>
    {visible.length ? <div className="action-items-list">{visible.map((task) => {
      const isOverdue = Boolean(task.due_date && task.due_date < today && task.status !== 'Completed')
      return <article className={`action-item-row ${isOverdue ? 'action-item-overdue' : ''}`} key={task.id}>
        <span className={`task-status-mark task-${task.status.toLowerCase().replace(' ', '-')}`}>{task.status === 'Completed' ? <Check size={13} /> : null}</span>
        <div className="action-item-main"><strong>{task.title}</strong><p>{task.description || 'No task description.'}</p><div className="action-item-context">{task.assigned_member_name && <span><UsersRound size={11} />{task.assigned_member_name.replace(/^Demo\s+/, '')}</span>}{task.meeting_title && <span><CalendarClock size={11} />{task.meeting_title}</span>}{task.project_title && <span><Target size={11} />{task.project_title}</span>}</div></div>
        <div className="action-item-meta"><span className={`priority-pill priority-${task.priority.toLowerCase()}`}>{task.priority}</span><span className={isOverdue ? 'due-overdue' : ''}>{task.due_date ? `${isOverdue ? 'Overdue · ' : 'Due '}${new Date(`${task.due_date}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : 'No due date'}</span><select aria-label={`Status for ${task.title}`} value={task.status} onChange={(event) => onStatus(task, event.target.value as ActionStatus)}>{actionStatuses.map((status) => <option key={status}>{status}</option>)}</select></div>
        <div className="action-item-actions"><button className="icon-action" aria-label={`Edit ${task.title}`} onClick={() => onEdit(task)}><FileText size={14} /></button><button className="icon-action danger-action" aria-label={`Delete ${task.title}`} onClick={() => onDelete(task)}><X size={14} /></button></div>
      </article>
    })}</div> : <div className="collab-empty"><CheckCircle2 size={23} /><strong>{tasks.length ? 'No tasks match these filters' : 'No action items yet'}</strong><span>{tasks.length ? 'Adjust the priority, owner, or due-date filters.' : 'Add a task here or capture a follow-up from a meeting.'}</span>{!tasks.length && <button className="collab-primary-button" onClick={onCreate}><Plus size={14} /> Add an action item</button>}</div>}
  </section>
}

function ActionItemForm({ draft, setDraft, meetings, projects, collaborators, editing, onSubmit, onClose }: {
  draft: TaskDraft
  setDraft: (value: TaskDraft) => void
  meetings: Meeting[]
  projects: CollaborationProject[]
  collaborators: Collaborator[]
  editing: boolean
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onClose: () => void
}) {
  return <Modal title={editing ? 'Edit action item' : 'Create action item'} eyebrow="TASK TRACKER" onClose={onClose}>
    <form className="collab-form" onSubmit={onSubmit}>
      <label>Task title<input required minLength={3} maxLength={200} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="e.g. Prepare the sprint demo" /></label>
      <label>Description<textarea rows={3} maxLength={3000} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} placeholder="What needs to be done?" /></label>
      <div className="collab-form-two-col"><label>Assigned member<select value={draft.assigned_profile_id} onChange={(event) => setDraft({ ...draft, assigned_profile_id: event.target.value })}><option value="">Unassigned</option>{collaborators.map((profile) => <option value={profile.id} key={profile.id}>{profile.name.replace(/^Demo\s+/, '')}</option>)}</select></label><label>Due date<input type="date" value={draft.due_date} onChange={(event) => setDraft({ ...draft, due_date: event.target.value })} /></label></div>
      <div className="collab-form-two-col"><label>Priority<select value={draft.priority} onChange={(event) => setDraft({ ...draft, priority: event.target.value as ActionPriority })}>{priorities.map((priority) => <option key={priority}>{priority}</option>)}</select></label><label>Status<select value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value as ActionStatus })}>{actionStatuses.map((status) => <option key={status}>{status}</option>)}</select></label></div>
      <div className="collab-form-two-col"><label>Related meeting<select value={draft.meeting_id} onChange={(event) => setDraft({ ...draft, meeting_id: event.target.value })}><option value="">No meeting</option>{meetings.map((meeting) => <option value={meeting.id} key={meeting.id}>{meeting.title}</option>)}</select></label><label>Related project<select value={draft.project_id} onChange={(event) => setDraft({ ...draft, project_id: event.target.value })}><option value="">No project</option>{projects.map((project) => <option value={project.id} key={project.id}>{project.title}</option>)}</select></label></div>
      <div className="collab-modal-actions"><button type="button" className="collab-secondary-button" onClick={onClose}>Cancel</button><button className="collab-primary-button">{editing ? 'Save changes' : 'Create action item'}</button></div>
    </form>
  </Modal>
}

function Modal({ title, eyebrow, onClose, children }: { title: string; eyebrow: string; onClose: () => void; children: React.ReactNode }) {
  return <div className="collab-modal-scrim" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="collab-modal" role="dialog" aria-modal="true" aria-labelledby="collab-modal-title"><header className="collab-modal-header"><div><p className="collab-eyebrow">{eyebrow}</p><h2 id="collab-modal-title">{title}</h2></div><button className="icon-action" aria-label="Close dialog" onClick={onClose}><X size={17} /></button></header>{children}</section></div>
}
