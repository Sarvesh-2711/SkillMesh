import { useEffect, useState } from 'react'
import { Bell, Database, Eye, KeyRound, RotateCcw, ShieldCheck, SlidersHorizontal, Volume2 } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import './Settings.css'

const preferenceKeys = {
  reducedMotion: 'skillmesh:reduced-motion',
  notifications: 'skillmesh:notifications-enabled',
  compactCards: 'skillmesh:compact-cards',
}

function readPreference(key: string, fallback: boolean) {
  return localStorage.getItem(key) === null ? fallback : localStorage.getItem(key) === 'true'
}

export default function SettingsPage() {
  const [reducedMotion, setReducedMotion] = useState(() => readPreference(preferenceKeys.reducedMotion, false))
  const [notifications, setNotifications] = useState(() => readPreference(preferenceKeys.notifications, true))
  const [compactCards, setCompactCards] = useState(() => readPreference(preferenceKeys.compactCards, false))
  const [notice, setNotice] = useState('')

  useEffect(() => {
    document.documentElement.classList.toggle('reduced-motion', reducedMotion)
    localStorage.setItem(preferenceKeys.reducedMotion, String(reducedMotion))
  }, [reducedMotion])

  useEffect(() => {
    localStorage.setItem(preferenceKeys.notifications, String(notifications))
    window.dispatchEvent(new Event('skillmesh-settings-changed'))
  }, [notifications])

  useEffect(() => {
    document.documentElement.classList.toggle('compact-cards', compactCards)
    localStorage.setItem(preferenceKeys.compactCards, String(compactCards))
  }, [compactCards])

  function resetPreferences() {
    if (!window.confirm('Reset this browser’s SkillMesh display preferences? Saved collaboration and tracker records will not be deleted.')) return
    Object.values(preferenceKeys).forEach((key) => localStorage.removeItem(key))
    document.documentElement.classList.remove('reduced-motion', 'compact-cards')
    setReducedMotion(false)
    setNotifications(true)
    setCompactCards(false)
    setNotice('Local display preferences reset. Workspace records were preserved.')
  }

  return (
    <div className="settings-page">
      <header className="settings-heading"><div><p className="section-overline">YOUR GUEST WORKSPACE</p><h1>Settings</h1><p>Manage browser preferences and review how this demo handles data.</p></div><span className="settings-guest-badge"><ShieldCheck size={15} /> Guest mode</span></header>
      {notice && <div className="settings-notice" role="status">{notice}</div>}

      <section className="settings-section">
        <div className="settings-section-heading"><span className="settings-section-icon"><SlidersHorizontal size={17} /></span><div><h2>Display preferences</h2><p>These preferences are saved in this browser only.</p></div></div>
        <Preference icon={Eye} title="Reduce motion" description="Limit nonessential transitions and animations." checked={reducedMotion} onChange={setReducedMotion} />
        <Preference icon={Bell} title="Enable notification center" description="Keep the notification center available in the top navigation." checked={notifications} onChange={setNotifications} />
        <Preference icon={Database} title="Compact cards" description="Use a denser layout for cards on supported module pages." checked={compactCards} onChange={setCompactCards} />
        <button className="settings-reset-button" onClick={resetPreferences}><RotateCcw size={14} /> Reset browser preferences</button>
      </section>

      <section className="settings-section">
        <div className="settings-section-heading"><span className="settings-section-icon violet"><KeyRound size={17} /></span><div><h2>Data and privacy</h2><p>Understand what is stored before sharing information.</p></div></div>
        <div className="settings-info-grid">
          <article><ShieldCheck size={17} /><div><strong>Guest collaboration data</strong><p>Teams, meetings, notes, tasks, and applications are stored in the backend’s guest workspace database. This demo has no account-level ownership.</p></div></article>
          <article><Database size={17} /><div><strong>Resume review</strong><p>PDF analysis is performed in memory; files and extracted resume text are not persisted by the API.</p></div></article>
          <article><Volume2 size={17} /><div><strong>Interview practice</strong><p>Answers and practice reports are saved to the local guest database. Speech features use your browser and are optional.</p></div></article>
        </div>
        <div className="settings-safety-note"><strong>Why is “reset all guest data” unavailable?</strong><p>Guest records currently have no owner/workspace ID. A broad reset could erase another person’s shared demo data, so this page only resets browser preferences. Add authenticated or workspace-scoped storage before enabling record deletion.</p></div>
      </section>

      <footer className="settings-footer"><span>SkillMesh · Local demo</span><span>API: {import.meta.env.VITE_API_URL || 'http://localhost:8000'}</span></footer>
    </div>
  )
}

function Preference({ icon: Icon, title, description, checked, onChange }: {
  icon: LucideIcon
  title: string
  description: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return <label className="settings-preference"><span className="preference-icon"><Icon size={16} /></span><span className="preference-copy"><strong>{title}</strong><small>{description}</small></span><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} /><span className="toggle-visual" aria-hidden="true" /></label>
}
