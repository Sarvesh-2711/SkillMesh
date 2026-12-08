import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import App from './App'

const summary = {
  demo_students: 8,
  available_skills: 14,
  active_projects: 2,
  demo_opportunities: 2,
  data_source: 'Demo Data',
  skill_distribution: [],
}

const profile = {
  id: 'recommended-student',
  name: 'Demo Match Candidate',
  branch: 'Computer Science',
  department: 'CSE',
  academic_year: 'Third Year',
  availability: 'Available',
  is_demo: true,
  skills: [{ name: 'Python', category: 'Programming', proficiency: 5 }],
}

const opportunity = {
  id: 'demo-opportunity',
  company: 'Demo Board',
  title: 'Demo Internship',
  description: 'Fictional listing for testing the opportunity workspace.',
  category: 'Engineering',
  location: 'Remote',
  job_type: 'Internship',
  deadline: null,
  application_url: null,
  eligibility: 'Demo only.',
  required_skills: ['Python'],
  eligible_departments: [],
  eligible_years: [],
  stipend: null,
  source_label: 'Fictional demo data',
  status: 'open',
  is_demo: true,
}

const interviewSession = {
  id: 'interview-session',
  category: 'Behavioral',
  difficulty: 'intermediate',
  duration_minutes: 20,
  mode: 'text',
  questions: [{ id: 'behavioral-1', category: 'Behavioral', difficulty: 'beginner', question: 'Tell me about a time you took ownership.', topic: 'Ownership' }],
  answers: {},
  status: 'in_progress',
  created_at: new Date().toISOString(),
  completed_at: null,
  report: null,
}

function apiResponse(url: string, init?: RequestInit): Response {
  if (url.endsWith('/api/summary')) return Response.json(summary)
  if (url.endsWith('/api/profiles')) return Response.json([profile])
  if (url.endsWith('/api/graph')) return Response.json({ nodes: [], edges: [], data_source: 'Demo Data' })
  if (url.endsWith('/api/talent') || url.includes('/api/talent?')) return Response.json([])
  if (url.endsWith('/api/skills')) return Response.json([])
  if (url.endsWith('/api/meetings')) return Response.json([])
  if (url.endsWith('/api/teams')) return Response.json([])
  if (url.endsWith('/api/action-items')) return Response.json([])
  if (url.endsWith('/api/invitations')) return Response.json([])
  if (url.includes('/api/notifications')) return Response.json([])
  if (url.endsWith('/api/interviews/categories')) return Response.json({ categories: [{ name: 'Behavioral', question_count: 3 }], evaluation: 'Rule-based' })
  if (url.includes('/api/interviews/sessions?')) return Response.json([])
  if (url.endsWith('/api/interviews/sessions') && init?.method === 'POST') return Response.json(interviewSession)
  if (url.includes('/api/interviews/sessions/') && url.includes('/answers/')) return Response.json({ ...interviewSession, answers: { 'behavioral-1': 'I took action and achieved a result.' } })
  if (url.endsWith('/api/interviews/sessions/interview-session/submit')) return Response.json({
    ...interviewSession,
    status: 'completed',
    completed_at: new Date().toISOString(),
    report: {
      overall_score: 72,
      rubric_disclaimer: 'Practice feedback only.',
      question_results: [{
        question_id: 'behavioral-1',
        question: 'Tell me about a time you took ownership.',
        topic: 'Ownership',
        answer: 'I took action and achieved a result.',
        score: 72,
        rubric: { concept_coverage: 67, completeness: 55, clarity: 70, structure: 80 },
        covered_concepts: ['ownership'],
        concepts_to_address: ['action', 'result'],
        feedback: 'Add more detail.',
        sample_answer: 'Describe a situation and outcome.',
      }],
      strengths: [],
      revision_topics: [],
    },
  })
  if (url.endsWith('/api/career-paths')) return Response.json({ paths: [{ role: 'Python Backend Developer', skills: ['Python'], interests: ['APIs'], portfolio_project: 'Build an API.' }] })
  if (url.endsWith('/api/career-paths/recommend')) return Response.json({
    recommendations: [{
      role: 'Python Backend Developer',
      match_score: 75,
      matched_skills: ['Python'],
      skills_to_develop: ['SQL'],
      matched_interests: [],
      learning_steps: ['Build a small API.'],
      portfolio_project: 'Build an API.',
      experience_level: 'beginner',
      explanation: 'One skill matched.',
    }],
    data_source: 'Curated local guides.',
    scoring: 'Exact skill and interest overlap.',
  })
  if (url.endsWith('/api/analytics/skills')) return Response.json({
    skill_distribution: [{ name: 'Python', category: 'Programming', students: 1, average_proficiency: 4 }],
    category_distribution: [{ category: 'Programming', skills: 1 }],
    department_distribution: [{ department: 'CSE', profiles: 1 }],
    totals: { profiles: 1, demo_profiles: 1, skills: 1, projects: 1, opportunities: 1, teams: 0, meetings: 0, action_items: 0 },
    data_source: 'Test workspace snapshot.',
  })
  if (url.endsWith('/api/opportunities?status=all')) return Response.json([opportunity])
  if (url.endsWith('/api/applications')) return Response.json([])
  if (url.includes('/api/search?')) return Response.json({ query: 'Python', results: [{ type: 'student', title: 'Demo Match Candidate', subtitle: 'CSE · Third Year', path: '/discover-talent', id: profile.id }] })
  if (url.endsWith('/api/projects')) return Response.json([{
    title: 'Demo Project', description: 'A project used for matching recommendations.',
    category: 'Research', team_size: 2, is_demo: true, required_skills: [{ name: 'Python', importance: 1 }],
  }])
  if (url.endsWith('/api/matching/recommend')) return Response.json({ individual_matches: [{ id: profile.id }] })
  return Response.json({ detail: 'Not found' }, { status: 404 })
}

describe('application navigation', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL, init?: RequestInit) => Promise.resolve(apiResponse(String(input), init))))
  })

  it('opens the Talent Universe page from the workspace sidebar', async () => {
    render(<MemoryRouter><App /></MemoryRouter>)

    fireEvent.click(await screen.findByRole('button', { name: 'Talent Universe' }))

    expect(await screen.findByRole('heading', { name: 'Talent Universe' })).toBeInTheDocument()
    expect(await screen.findByText('No talent data yet')).toBeInTheDocument()
  })

  it('uses the matching API to rank dashboard collaborators', async () => {
    render(<MemoryRouter><App /></MemoryRouter>)

    expect(await screen.findByText('Match Candidate')).toBeInTheDocument()
    expect(await screen.findByText('Matched to Demo Project')).toBeInTheDocument()
  })

  it('opens the working Discover Talent page from the sidebar', async () => {
    render(<MemoryRouter><App /></MemoryRouter>)

    const navigation = screen.getByRole('navigation', { name: 'Main navigation' })
    fireEvent.click(within(navigation).getByRole('button', { name: 'Discover Talent' }))

    expect(await screen.findByRole('heading', { name: 'Discover Talent' })).toBeInTheDocument()
    expect(await screen.findByText('No profiles match these filters')).toBeInTheDocument()
  })

  it('navigates into the Team DNA and Project Matcher workspaces', async () => {
    render(<MemoryRouter><App /></MemoryRouter>)
    const navigation = screen.getByRole('navigation', { name: 'Main navigation' })

    fireEvent.click(within(navigation).getByRole('button', { name: 'Team DNA' }))
    expect(await screen.findByRole('heading', { name: 'Team DNA' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: /Choose team members/ }, { timeout: 5000 })).toBeInTheDocument()

    fireEvent.click(within(navigation).getByRole('button', { name: 'Project Matcher' }))
    expect(await screen.findByRole('heading', { name: 'Project Matcher' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Project brief' }, { timeout: 5000 })).toBeInTheDocument()
  })

  it('opens the collaboration workspace and meeting scheduler', async () => {
    render(<MemoryRouter><App /></MemoryRouter>)
    const navigation = screen.getByRole('navigation', { name: 'Main navigation' })

    fireEvent.click(within(navigation).getByRole('button', { name: 'Meet & Collaborate' }))
    expect(await screen.findByRole('heading', { name: 'Meet & Collaborate' })).toBeInTheDocument()
    expect(await screen.findByText('Today’s meetings')).toBeInTheDocument()

    fireEvent.click(screen.getAllByRole('button', { name: 'Schedule a meeting' })[0])
    expect(await screen.findByRole('heading', { name: 'Schedule a meeting' })).toBeInTheDocument()
    expect(screen.getByLabelText('Meeting title')).toBeInTheDocument()
  })

  it('shows collaboration API errors instead of failing silently', async () => {
    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
      const url = String(input)
      return Promise.resolve(url.endsWith('/api/meetings')
        ? Response.json({ detail: 'Meeting service unavailable.' }, { status: 503 })
        : apiResponse(url))
    }))
    render(<MemoryRouter><App /></MemoryRouter>)
    const navigation = screen.getByRole('navigation', { name: 'Main navigation' })

    fireEvent.click(within(navigation).getByRole('button', { name: 'Meet & Collaborate' }))
    expect(await screen.findByText('Meeting service unavailable.')).toBeInTheDocument()
  })

  it('shows a useful error when a module API request fails', async () => {
    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
      const url = String(input)
      return Promise.resolve(url.endsWith('/api/graph')
        ? Response.json({ detail: 'Graph service unavailable.' }, { status: 503 })
        : apiResponse(url))
    }))
    render(<MemoryRouter><App /></MemoryRouter>)

    const navigation = screen.getByRole('navigation', { name: 'Main navigation' })
    fireEvent.click(within(navigation).getByRole('button', { name: 'Talent Universe' }))

    expect(await screen.findByText('Talent graph unavailable')).toBeInTheDocument()
    expect(screen.getByText('Graph service unavailable.')).toBeInTheDocument()
  })

  it('runs a guided interview session and displays its transparent report', async () => {
    render(<MemoryRouter><App /></MemoryRouter>)
    const navigation = screen.getByRole('navigation', { name: 'Main navigation' })
    fireEvent.click(within(navigation).getByRole('button', { name: 'Interview Studio' }))

    expect(await screen.findByRole('heading', { name: 'Interview Studio' })).toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: /Start practice/ }))
    expect(await screen.findByText('Tell me about a time you took ownership.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Your answer'), { target: { value: 'I took action and achieved a result.' } })
    fireEvent.click(screen.getByRole('button', { name: /Finish practice/ }))
    expect(await screen.findByRole('heading', { name: 'Session report' })).toBeInTheDocument()
    expect(screen.getByText('Practice feedback only.')).toBeInTheDocument()
  })

  it('opens the resume, career, opportunity, analytics, and settings modules', async () => {
    render(<MemoryRouter><App /></MemoryRouter>)
    const navigation = screen.getByRole('navigation', { name: 'Main navigation' })

    fireEvent.click(within(navigation).getByRole('button', { name: 'Resume Intelligence' }))
    expect(await screen.findByRole('heading', { name: 'Resume Intelligence' })).toBeInTheDocument()
    expect(screen.getByLabelText('Choose PDF resume')).toBeInTheDocument()

    fireEvent.click(within(navigation).getByRole('button', { name: 'Career Path Finder' }))
    expect(await screen.findByRole('heading', { name: 'Career Path Finder' })).toBeInTheDocument()
    const recommend = await screen.findByRole('button', { name: /Find my career paths/ })
    await waitFor(() => expect(recommend).toBeEnabled())
    fireEvent.click(recommend)
    expect(await screen.findByText('Python Backend Developer')).toBeInTheDocument()

    fireEvent.click(within(navigation).getByRole('button', { name: 'Opportunity Radar' }))
    expect(await screen.findByRole('heading', { name: 'Opportunity Radar' })).toBeInTheDocument()
    expect(await screen.findByText('Demo Internship')).toBeInTheDocument()

    fireEvent.click(within(navigation).getByRole('button', { name: 'Skill Analytics' }))
    expect(await screen.findByRole('heading', { name: 'Skill Analytics' })).toBeInTheDocument()
    expect(await screen.findByText('Student skills represented')).toBeInTheDocument()

    fireEvent.click(within(navigation).getByRole('button', { name: 'Settings' }))
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument()
  })

  it('searches workspace data and opens the matched module', async () => {
    render(<MemoryRouter><App /></MemoryRouter>)
    const search = screen.getByRole('textbox', { name: 'Search SkillMesh' })
    fireEvent.change(search, { target: { value: 'Python' } })
    fireEvent.focus(search)

    fireEvent.click(await screen.findByRole('button', { name: /Demo Match Candidate/ }))
    expect(await screen.findByRole('heading', { name: 'Discover Talent' })).toBeInTheDocument()
  })
})
