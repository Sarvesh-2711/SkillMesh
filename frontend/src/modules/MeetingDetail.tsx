import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CalendarClock,
  Check,
  CheckCircle2,
  Clipboard,
  Clock3,
  ExternalLink,
  FileText,
  LoaderCircle,
  Plus,
  Save,
  Trash2,
  UsersRound,
  X,
} from 'lucide-react'
import {
  addAgendaItem,
  addMeetingDecision,
  deleteAgendaItem,
  getMeeting,
  reorderAgenda,
  saveMeetingNotes,
  updateAgendaItem,
} from './collaborationApi'
import type { Collaborator, Meeting } from './collaborationTypes'
import './Collaboration.css'

type DetailTab = 'agenda' | 'notes' | 'decisions'

function meetingDateLabel(meeting: Meeting) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: meeting.timezone,
      timeZoneName: 'short',
    }).format(new Date(meeting.starts_at))
  } catch {
    return new Date(meeting.starts_at).toLocaleString()
  }
}

function meetingStatus(meeting: Meeting) {
  if (meeting.status === 'cancelled') return 'Cancelled'
  if (meeting.status === 'completed' || new Date(meeting.starts_at).getTime() < Date.now()) return 'Past meeting'
  return 'Upcoming'
}

function canEditMeeting(meeting: Meeting) {
  return meeting.status === 'scheduled' && new Date(meeting.starts_at).getTime() >= Date.now()
}

export default function MeetingDetail({
  meeting: initialMeeting,
  collaborators,
  onClose,
  onEdit,
  onCancel,
  onCreateAction,
  onChanged,
}: {
  meeting: Meeting
  collaborators: Collaborator[]
  onClose: () => void
  onEdit: (meeting: Meeting) => void
  onCancel: (meeting: Meeting) => void
  onCreateAction: (meeting: Meeting) => void
  onChanged: () => void
}) {
  const [meeting, setMeeting] = useState(initialMeeting)
  const [activeTab, setActiveTab] = useState<DetailTab>('agenda')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [markdown, setMarkdown] = useState(initialMeeting.notes?.markdown ?? '')
  const [summary, setSummary] = useState(initialMeeting.notes?.manual_summary ?? '')
  const [decisionText, setDecisionText] = useState('')
  const [decisionOwner, setDecisionOwner] = useState('')
  const [agendaTitle, setAgendaTitle] = useState('')
  const [agendaDescription, setAgendaDescription] = useState('')
  const [agendaOwner, setAgendaOwner] = useState('')
  const [agendaMinutes, setAgendaMinutes] = useState(10)
  const [editingItemId, setEditingItemId] = useState('')
  const [editDraft, setEditDraft] = useState({ title: '', description: '', owner_profile_id: '', estimated_minutes: 10 })
  const [copied, setCopied] = useState(false)

  const totalAgendaMinutes = useMemo(
    () => meeting.agenda_items.reduce((total, item) => total + item.estimated_minutes, 0),
    [meeting.agenda_items],
  )

  const refresh = async (showLoading = false) => {
    if (showLoading) setLoading(true)
    setError('')
    try {
      const current = await getMeeting(meeting.id)
      setMeeting(current)
      setMarkdown(current.notes?.markdown ?? '')
      setSummary(current.notes?.manual_summary ?? '')
      onChanged()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not refresh meeting details.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    getMeeting(initialMeeting.id).then((current) => {
      if (!active) return
      setMeeting(current)
      setMarkdown(current.notes?.markdown ?? '')
      setSummary(current.notes?.manual_summary ?? '')
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Could not load meeting details.')
    })
    return () => { active = false }
  }, [initialMeeting.id])

  const mutate = async (operation: () => Promise<unknown>, successMessage: string) => {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await operation()
      await refresh()
      setNotice(successMessage)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The meeting update could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  const saveNotes = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void mutate(
      () => saveMeetingNotes(meeting.id, { markdown, manual_summary: summary }),
      'Meeting notes saved to the local workspace.',
    )
  }

  const createAgendaItem = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void mutate(() => addAgendaItem(meeting.id, {
      title: agendaTitle.trim(),
      description: agendaDescription.trim(),
      owner_profile_id: agendaOwner || null,
      estimated_minutes: agendaMinutes,
    }), 'Agenda item added.')
    setAgendaTitle('')
    setAgendaDescription('')
    setAgendaOwner('')
    setAgendaMinutes(10)
  }

  const addDecision = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void mutate(() => addMeetingDecision(meeting.id, decisionText.trim(), decisionOwner || null), 'Decision recorded.')
    setDecisionText('')
    setDecisionOwner('')
  }

  const startEditing = (item: Meeting['agenda_items'][number]) => {
    setEditingItemId(item.id)
    setEditDraft({
      title: item.title,
      description: item.description,
      owner_profile_id: item.owner_profile_id ?? '',
      estimated_minutes: item.estimated_minutes,
    })
  }

  const saveAgendaEdit = (event: FormEvent<HTMLFormElement>, itemId: string) => {
    event.preventDefault()
    void mutate(() => updateAgendaItem(meeting.id, itemId, {
      title: editDraft.title.trim(),
      description: editDraft.description.trim(),
      owner_profile_id: editDraft.owner_profile_id || null,
      estimated_minutes: editDraft.estimated_minutes,
    }), 'Agenda item updated.')
    setEditingItemId('')
  }

  const moveAgendaItem = (index: number, direction: -1 | 1) => {
    const items = [...meeting.agenda_items]
    const destination = index + direction
    if (destination < 0 || destination >= items.length) return
    ;[items[index], items[destination]] = [items[destination], items[index]]
    void mutate(() => reorderAgenda(meeting.id, items.map((item) => item.id)), 'Agenda order updated.')
  }

  const copyMeetingLink = async () => {
    try {
      await navigator.clipboard.writeText(meeting.room_url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setError('Clipboard access is unavailable. Select and copy the meeting URL manually.')
    }
  }

  return (
    <div className="collab-modal-scrim" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="meeting-detail-modal" role="dialog" aria-modal="true" aria-labelledby="meeting-detail-title">
        <header className="meeting-detail-header">
          <div className="meeting-detail-title-wrap">
            <span className="collab-icon-tile"><CalendarClock size={19} /></span>
            <div>
              <p className="collab-eyebrow">{meeting.meeting_type.toUpperCase()} · {meeting.is_demo ? 'DEMO MEETING' : 'GUEST WORKSPACE'}</p>
              <h2 id="meeting-detail-title">{meeting.title}</h2>
              <p>{meeting.project_title ? `${meeting.project_title} · ` : ''}{meetingDateLabel(meeting)} · {meeting.duration_minutes} min</p>
            </div>
          </div>
          <div className="meeting-detail-head-actions">
            <span className={`meeting-status status-${meetingStatus(meeting).toLowerCase().replace(' ', '-')}`}>{meetingStatus(meeting)}</span>
            <button className="icon-action" aria-label="Close meeting details" onClick={onClose}><X size={17} /></button>
          </div>
        </header>

        {error && <div className="collab-inline-error" role="alert"><AlertCircle size={15} />{error}<button onClick={() => void refresh(true)}>Retry</button></div>}
        {notice && <div className="collab-inline-success" role="status"><CheckCircle2 size={15} />{notice}<button onClick={() => setNotice('')} aria-label="Dismiss confirmation"><X size={14} /></button></div>}

        <div className="meeting-detail-main">
          <div className="meeting-detail-primary">
            <div className="jitsi-card">
              <div className="jitsi-card-copy">
                <span className="external-provider-tag"><ExternalLink size={12} /> EXTERNAL PROVIDER · {meeting.provider}</span>
                <strong>Join this meeting on Jitsi</strong>
                <small>Public Jitsi rooms do not have SkillMesh access controls. Share the link only with people you intend to invite.</small>
              </div>
              <div className="jitsi-card-actions">
                <a className={`collab-primary-button ${meeting.status === 'cancelled' || !meeting.room_url ? 'button-disabled' : ''}`} href={meeting.status === 'cancelled' ? undefined : meeting.room_url} target="_blank" rel="noreferrer" aria-disabled={meeting.status === 'cancelled' || !meeting.room_url}>
                  <ExternalLink size={15} /> Join meeting
                </a>
                <button className="collab-secondary-button" onClick={() => void copyMeetingLink()} disabled={!meeting.room_url}><Clipboard size={14} />{copied ? 'Copied' : 'Copy link'}</button>
              </div>
              <code className="meeting-room-url">{meeting.room_url || 'No meeting URL available.'}</code>
            </div>

            <div className="meeting-detail-tabs" role="tablist" aria-label="Meeting workspace">
              {([
                ['agenda', 'Agenda', meeting.agenda_items.length],
                ['notes', 'Notes', null],
                ['decisions', 'Decisions', meeting.decisions.length],
              ] as const).map(([id, label, count]) => <button key={id} role="tab" aria-selected={activeTab === id} className={activeTab === id ? 'meeting-tab-active' : ''} onClick={() => setActiveTab(id)}>{label}{count !== null && <span>{count}</span>}</button>)}
            </div>

            {activeTab === 'agenda' && <section className="meeting-detail-section">
              <div className="section-title-row"><div><p className="collab-eyebrow">MEETING PLAN</p><h3>Agenda</h3></div><span className="agenda-total"><Clock3 size={13} /> {totalAgendaMinutes} min planned</span></div>
              {meeting.agenda_items.length ? <div className="agenda-items">
                {meeting.agenda_items.map((item, index) => <article className={`agenda-item-card ${item.completed ? 'agenda-item-done' : ''}`} key={item.id}>
                  {editingItemId === item.id ? <form className="agenda-edit-form" onSubmit={(event) => saveAgendaEdit(event, item.id)}>
                    <input required minLength={2} maxLength={200} aria-label="Agenda item title" value={editDraft.title} onChange={(event) => setEditDraft({ ...editDraft, title: event.target.value })} />
                    <textarea aria-label="Agenda item description" rows={2} value={editDraft.description} onChange={(event) => setEditDraft({ ...editDraft, description: event.target.value })} />
                    <div className="agenda-edit-fields">
                      <select aria-label="Agenda item owner" value={editDraft.owner_profile_id} onChange={(event) => setEditDraft({ ...editDraft, owner_profile_id: event.target.value })}><option value="">No owner</option>{collaborators.map((profile) => <option value={profile.id} key={profile.id}>{profile.name.replace(/^Demo\s+/, '')}</option>)}</select>
                      <input aria-label="Estimated minutes" type="number" min={1} max={480} value={editDraft.estimated_minutes} onChange={(event) => setEditDraft({ ...editDraft, estimated_minutes: Number(event.target.value) })} />
                      <button className="collab-primary-button" disabled={saving}><Save size={13} /> Save</button>
                      <button type="button" className="collab-secondary-button" onClick={() => setEditingItemId('')}>Cancel</button>
                    </div>
                  </form> : <>
                    <button className={`agenda-complete-toggle ${item.completed ? 'is-complete' : ''}`} aria-label={item.completed ? `Mark ${item.title} incomplete` : `Mark ${item.title} complete`} onClick={() => void mutate(() => updateAgendaItem(meeting.id, item.id, { completed: !item.completed }), item.completed ? 'Agenda item reopened.' : 'Agenda item completed.')}><Check size={14} /></button>
                    <div className="agenda-item-copy"><strong>{item.title}</strong>{item.description && <p>{item.description}</p>}<small>{item.owner_name ? `${item.owner_name.replace(/^Demo\s+/, '')} · ` : ''}{item.estimated_minutes} min</small></div>
                    <div className="agenda-item-actions">
                      <button className="icon-action" aria-label={`Move ${item.title} up`} disabled={index === 0 || saving} onClick={() => moveAgendaItem(index, -1)}><ArrowUp size={14} /></button>
                      <button className="icon-action" aria-label={`Move ${item.title} down`} disabled={index === meeting.agenda_items.length - 1 || saving} onClick={() => moveAgendaItem(index, 1)}><ArrowDown size={14} /></button>
                      <button className="icon-action" aria-label={`Edit ${item.title}`} disabled={saving} onClick={() => startEditing(item)}><FileText size={14} /></button>
                      <button className="icon-action danger-action" aria-label={`Delete ${item.title}`} disabled={saving} onClick={() => void mutate(() => deleteAgendaItem(meeting.id, item.id), 'Agenda item removed.')}><Trash2 size={14} /></button>
                    </div>
                  </>}
                </article>)}
              </div> : <div className="collab-empty compact-empty"><CheckCircle2 size={18} /><strong>No agenda yet</strong><span>Add a few focused items to keep the meeting on track.</span></div>}

              <form className="agenda-add-form" onSubmit={createAgendaItem}>
                <div className="agenda-add-heading"><Plus size={15} /><strong>Add agenda item</strong></div>
                <input required minLength={2} maxLength={200} value={agendaTitle} onChange={(event) => setAgendaTitle(event.target.value)} placeholder="Topic or decision to cover" />
                <textarea rows={2} value={agendaDescription} onChange={(event) => setAgendaDescription(event.target.value)} placeholder="Optional context" />
                <div className="agenda-add-fields">
                  <select aria-label="Assign agenda owner" value={agendaOwner} onChange={(event) => setAgendaOwner(event.target.value)}><option value="">Optional owner</option>{collaborators.map((profile) => <option value={profile.id} key={profile.id}>{profile.name.replace(/^Demo\s+/, '')}</option>)}</select>
                  <label><span>Minutes</span><input type="number" min={1} max={480} value={agendaMinutes} onChange={(event) => setAgendaMinutes(Number(event.target.value))} /></label>
                  <button className="collab-primary-button" disabled={saving || !agendaTitle.trim()}><Plus size={14} /> Add to agenda</button>
                </div>
              </form>
            </section>}

            {activeTab === 'notes' && <section className="meeting-detail-section">
              <form className="meeting-notes-form" onSubmit={saveNotes}>
                <div className="section-title-row"><div><p className="collab-eyebrow">MARKDOWN SUPPORTED</p><h3>Meeting notes</h3></div><span className="manual-summary-tag">Manual notes · no transcription</span></div>
                <label>Notes<textarea rows={10} value={markdown} onChange={(event) => setMarkdown(event.target.value)} placeholder={'## Discussion\n- What did the team learn?\n\n## Follow-up'} /></label>
                <label>Manual summary<textarea rows={3} value={summary} onChange={(event) => setSummary(event.target.value)} placeholder="Write a concise summary of the discussion and outcomes." /></label>
                <button className="collab-primary-button" disabled={saving}><Save size={14} /> Save notes</button>
              </form>
              {meeting.notes?.updated_at && <p className="notes-saved-at">Last saved {new Date(meeting.notes.updated_at).toLocaleString()}</p>}
            </section>}

            {activeTab === 'decisions' && <section className="meeting-detail-section">
              <div className="section-title-row"><div><p className="collab-eyebrow">DECISION LOG</p><h3>Decisions</h3></div><span className="agenda-total">{meeting.decisions.length} recorded</span></div>
              {meeting.decisions.length ? <div className="decision-list">{meeting.decisions.map((decision) => <article className="decision-card" key={decision.id}><span><CheckCircle2 size={16} /></span><div><strong>{decision.text}</strong><small>{decision.owner_name ? `Owner: ${decision.owner_name.replace(/^Demo\s+/, '')} · ` : ''}{new Date(decision.created_at).toLocaleString()}</small></div></article>)}</div> : <div className="collab-empty compact-empty"><CheckCircle2 size={18} /><strong>No decisions recorded</strong><span>Capture agreed outcomes here so the team has a shared reference.</span></div>}
              <form className="decision-add-form" onSubmit={addDecision}>
                <label>Decision<textarea required minLength={2} maxLength={3000} rows={3} value={decisionText} onChange={(event) => setDecisionText(event.target.value)} placeholder="What did the group decide?" /></label>
                <div><select aria-label="Decision owner" value={decisionOwner} onChange={(event) => setDecisionOwner(event.target.value)}><option value="">No owner</option>{collaborators.map((profile) => <option key={profile.id} value={profile.id}>{profile.name.replace(/^Demo\s+/, '')}</option>)}</select><button className="collab-primary-button" disabled={saving || !decisionText.trim()}><CheckCircle2 size={14} /> Record decision</button></div>
              </form>
            </section>}
          </div>

          <aside className="meeting-detail-sidebar">
            <section className="meeting-sidebar-card">
              <p className="collab-eyebrow">MEETING OVERVIEW</p>
              <p className="meeting-description">{meeting.description || 'No meeting description.'}</p>
              <div className="meeting-meta-list"><span><Clock3 size={14} /><b>{meeting.duration_minutes} minutes</b></span><span><CalendarClock size={14} /><b>{meeting.timezone}</b></span><span><UsersRound size={14} /><b>{meeting.participants.length} participants</b></span></div>
            </section>
            <section className="meeting-sidebar-card">
              <div className="section-title-row"><div><p className="collab-eyebrow">INVITED</p><h3>Participants</h3></div></div>
              {meeting.participants.length ? <div className="meeting-participant-list">{meeting.participants.map((participant, index) => <div key={participant.id}><span className={`collab-avatar avatar-tone-${index % 5}`}>{participant.name.replace(/^Demo\s+/, '').split(' ').map((word) => word[0]).slice(0, 2).join('')}</span><span><strong>{participant.name.replace(/^Demo\s+/, '')}</strong><small>{participant.department} · {participant.role}</small></span></div>)}</div> : <p className="collab-muted">No participants added.</p>}
            </section>
            <section className="meeting-sidebar-card meeting-controls-card">
              <p className="collab-eyebrow">MANAGE MEETING</p>
              <button className="collab-secondary-button full-width" disabled={!canEditMeeting(meeting)} onClick={() => onEdit(meeting)}><FileText size={14} /> Edit meeting</button>
              <button className="collab-secondary-button full-width" onClick={() => onCreateAction(meeting)}><Plus size={14} /> Create action item</button>
              <button className="collab-secondary-button danger-secondary full-width" disabled={meeting.status !== 'scheduled'} onClick={() => onCancel(meeting)}><X size={14} /> Cancel meeting</button>
            </section>
          </aside>
        </div>
        {loading && <div className="meeting-refresh-overlay"><LoaderCircle size={18} className="collab-spin" />Refreshing meeting…</div>}
      </section>
    </div>
  )
}
