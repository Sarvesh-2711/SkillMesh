import { useEffect, useState } from 'react'
import { Activity, BriefcaseBusiness, CalendarDays, Network, RefreshCw, UsersRound, Zap, type LucideIcon } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import './SkillAnalytics.css'

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000'
const chartColors = ['#00d9ff', '#8e75ff', '#44dbb5', '#ffbd69', '#e982c8', '#5e9cff', '#b6e36c']

type AnalyticsData = {
  skill_distribution: { name: string; category: string; students: number; average_proficiency: number | null }[]
  category_distribution: { category: string; skills: number }[]
  department_distribution: { department: string; profiles: number }[]
  totals: {
    profiles: number
    demo_profiles: number
    skills: number
    projects: number
    opportunities: number
    teams: number
    meetings: number
    action_items: number
  }
  data_source: string
}

async function fetchAnalyticsData(): Promise<AnalyticsData> {
  const response = await fetch(`${apiUrl}/api/analytics/skills`)
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const detail = typeof body === 'object' && body !== null && 'detail' in body && typeof body.detail === 'string' ? body.detail : 'Analytics data could not be loaded.'
    throw new Error(detail)
  }
  return body as AnalyticsData
}

export default function SkillAnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function load() {
    setLoading(true)
    setError('')
    try {
      setData(await fetchAnalyticsData())
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Analytics data could not be loaded.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    fetchAnalyticsData().then((result) => {
      if (active) setData(result)
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Analytics data could not be loaded.')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [])

  const topSkills = data?.skill_distribution.slice(0, 10) ?? []

  return (
    <div className="analytics-page">
      <header className="analytics-heading">
        <div><p className="section-overline">DATA FROM THE CURRENT WORKSPACE</p><h1>Skill Analytics</h1><p>Explore skills, proficiency, and collaboration activity from the live SkillMesh database.</p></div>
        <button className="analytics-refresh" disabled={loading} onClick={() => void load()}><RefreshCw size={14} /> Refresh snapshot</button>
      </header>
      {error && <div className="analytics-alert" role="alert">{error}<button onClick={() => void load()}>Retry</button></div>}
      {loading && !data ? <div className="analytics-loading">Loading current workspace metrics…</div> : data && <>
        <div className="analytics-stats">
          <Metric icon={UsersRound} label="Profiles" value={data.totals.profiles} note={`${data.totals.demo_profiles} labeled demo profiles`} />
          <Metric icon={Zap} label="Skills" value={data.totals.skills} note="Catalog entries" />
          <Metric icon={Network} label="Projects & teams" value={data.totals.projects + data.totals.teams} note={`${data.totals.projects} projects · ${data.totals.teams} teams`} />
          <Metric icon={Activity} label="Open opportunities" value={data.totals.opportunities} note="Includes labeled demo records" />
          <Metric icon={CalendarDays} label="Meetings" value={data.totals.meetings} note="Scheduled and historical" />
          <Metric icon={BriefcaseBusiness} label="Action items" value={data.totals.action_items} note="All tracked statuses" />
        </div>

        <div className="analytics-chart-grid">
          <section className="analytics-panel skill-distribution-panel">
            <div className="analytics-panel-heading"><div><p className="section-overline">TALENT GRAPH</p><h2>Student skills represented</h2></div><span>TOP 10</span></div>
            {topSkills.length ? <div className="analytics-chart-wrap">
              <ResponsiveContainer width="100%" height={340}>
                <BarChart data={topSkills} layout="vertical" margin={{ left: 10, right: 24, top: 5, bottom: 5 }}>
                  <CartesianGrid stroke="rgba(148,163,184,.1)" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fill: '#8fa0b8', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="name" width={115} tick={{ fill: '#bdc9db', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <Tooltip cursor={{ fill: 'rgba(0,217,255,.05)' }} contentStyle={{ background: '#101a2d', border: '1px solid rgba(148,163,184,.2)', borderRadius: 10, color: '#f3f6ff', fontSize: 11 }} />
                  <Bar dataKey="students" name="Profiles" fill="#00d9ff" radius={[0, 5, 5, 0]} maxBarSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div> : <EmptyState>No skill/profile relationships are available.</EmptyState>}
            <p className="analytics-chart-note">Counts reflect profile skill records, not endorsements or verified credentials.</p>
          </section>

          <section className="analytics-panel">
            <div className="analytics-panel-heading"><div><p className="section-overline">CATALOG MIX</p><h2>Skills by category</h2></div><span>{data.category_distribution.length} GROUPS</span></div>
            {data.category_distribution.length ? <div className="analytics-pie-wrap">
              <ResponsiveContainer width="100%" height={270}>
                <PieChart>
                  <Pie data={data.category_distribution} dataKey="skills" nameKey="category" cx="50%" cy="48%" innerRadius={62} outerRadius={94} paddingAngle={3}>
                    {data.category_distribution.map((item, index) => <Cell key={item.category} fill={chartColors[index % chartColors.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ background: '#101a2d', border: '1px solid rgba(148,163,184,.2)', borderRadius: 10, color: '#f3f6ff', fontSize: 11 }} />
                  <Legend iconType="circle" wrapperStyle={{ color: '#aebbd0', fontSize: 9 }} />
                </PieChart>
              </ResponsiveContainer>
            </div> : <EmptyState>No skill categories are available.</EmptyState>}
          </section>

          <section className="analytics-panel">
            <div className="analytics-panel-heading"><div><p className="section-overline">PROFILE DISTRIBUTION</p><h2>By department</h2></div><span>WORKSPACE</span></div>
            {data.department_distribution.length ? <div className="analytics-chart-wrap compact-chart">
              <ResponsiveContainer width="100%" height={270}>
                <BarChart data={data.department_distribution} margin={{ left: 0, right: 10, top: 12, bottom: 5 }}>
                  <CartesianGrid stroke="rgba(148,163,184,.1)" vertical={false} />
                  <XAxis dataKey="department" tick={{ fill: '#9eacc2', fontSize: 9 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: '#8fa0b8', fontSize: 9 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: '#101a2d', border: '1px solid rgba(148,163,184,.2)', borderRadius: 10, color: '#f3f6ff', fontSize: 11 }} />
                  <Bar dataKey="profiles" name="Profiles" fill="#8e75ff" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div> : <EmptyState>No department data is available.</EmptyState>}
          </section>

          <section className="analytics-panel proficiency-panel">
            <div className="analytics-panel-heading"><div><p className="section-overline">SELF-REPORTED LEVELS</p><h2>Average proficiency</h2></div><span>1–5 SCALE</span></div>
            <div className="proficiency-list">{topSkills.slice(0, 7).map((skill) => <div className="proficiency-row" key={skill.name}><span>{skill.name}</span><div><i><em style={{ width: `${((skill.average_proficiency ?? 0) / 5) * 100}%` }} /></i></div><strong>{skill.average_proficiency?.toFixed(1) ?? '—'}</strong></div>)}</div>
            <p className="analytics-chart-note">Proficiency values are user-provided levels and are not independently assessed.</p>
          </section>
        </div>
        <footer className="analytics-footer"><span>{data.data_source}</span><span>Snapshot is refreshed when you request it.</span></footer>
      </>}
    </div>
  )
}

function Metric({ icon: Icon, label, value, note }: { icon: LucideIcon; label: string; value: number; note: string }) {
  return <article className="analytics-metric"><span className="metric-icon"><Icon size={17} /></span><div><span>{label}</span><strong>{value}</strong><small>{note}</small></div></article>
}

function EmptyState({ children }: { children: string }) {
  return <div className="analytics-empty">{children}</div>
}
