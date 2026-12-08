import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, CalendarDays, ChevronLeft, ChevronRight, LoaderCircle } from 'lucide-react'
import { getCalendarEvents } from './collaborationApi'
import type { CalendarEvent } from './collaborationTypes'
import './Collaboration.css'

type CalendarMode = 'month' | 'week' | 'agenda'

function localDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function dateOnly(value: string) {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  return new Date(year, month - 1, day)
}

function eventDateKey(event: CalendarEvent) {
  if (event.type !== 'meeting' || !event.timezone) return event.starts_at.slice(0, 10)
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: event.timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(event.starts_at))
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
    return `${values.year}-${values.month}-${values.day}`
  } catch {
    return localDateKey(new Date(event.starts_at))
  }
}

function startOfWeek(date: Date) {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  result.setDate(result.getDate() - result.getDay())
  return result
}

function displayTime(event: CalendarEvent) {
  if (event.type !== 'meeting') return 'All day'
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: event.timezone ?? undefined,
    }).format(new Date(event.starts_at))
  } catch {
    return new Date(event.starts_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  }
}

export default function CollaborationCalendar({
  onOpenMeeting,
}: {
  onOpenMeeting: (id: string) => void
}) {
  const [mode, setMode] = useState<CalendarMode>('month')
  const [anchor, setAnchor] = useState(() => new Date())
  const [events, setEvents] = useState<CalendarEvent[]>([])
  const [loadedRangeKey, setLoadedRangeKey] = useState('')
  const [loadError, setLoadError] = useState<{ rangeKey: string; message: string } | null>(null)
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null)

  const range = useMemo(() => {
    if (mode === 'month') {
      const monthStart = new Date(anchor.getFullYear(), anchor.getMonth(), 1)
      const gridStart = startOfWeek(monthStart)
      const monthEnd = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0)
      const gridEnd = startOfWeek(monthEnd)
      gridEnd.setDate(gridEnd.getDate() + 6)
      return { from: gridStart, to: gridEnd }
    }
    if (mode === 'week') {
      const from = startOfWeek(anchor)
      const to = new Date(from)
      to.setDate(to.getDate() + 6)
      return { from, to }
    }
    const from = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate())
    const to = new Date(from)
    to.setDate(to.getDate() + 30)
    return { from, to }
  }, [anchor, mode])

  const rangeKey = `${localDateKey(range.from)}:${localDateKey(range.to)}`
  const [retryCount, setRetryCount] = useState(0)
  const requestKey = `${rangeKey}:${retryCount}`
  const loading = loadedRangeKey !== requestKey
  const error = loadError?.rangeKey === rangeKey ? loadError.message : ''

  useEffect(() => {
    let active = true
    const start = new Date(range.from)
    const end = new Date(range.to)
    start.setDate(start.getDate() - 1)
    end.setDate(end.getDate() + 1)
    getCalendarEvents(localDateKey(start), localDateKey(end)).then((result) => {
      if (active) {
        setEvents(result.events)
        setLoadError(null)
      }
    }).catch((reason: unknown) => {
      if (active) setLoadError({
        rangeKey,
        message: reason instanceof Error ? reason.message : 'Could not load calendar events.',
      })
    }).finally(() => {
      if (active) setLoadedRangeKey(requestKey)
    })
    return () => { active = false }
  }, [range, rangeKey, requestKey])

  const days = useMemo(() => {
    const result: Date[] = []
    const day = new Date(range.from)
    while (day <= range.to) {
      result.push(new Date(day))
      day.setDate(day.getDate() + 1)
    }
    return result
  }, [range])

  const visibleEvents = events.filter((event) => {
    const key = eventDateKey(event)
    return key >= localDateKey(range.from) && key <= localDateKey(range.to)
  }).sort((a, b) => a.starts_at.localeCompare(b.starts_at))

  const move = (direction: -1 | 1) => {
    setSelectedEvent(null)
    setAnchor((current) => {
      const next = new Date(current)
      if (mode === 'month') next.setMonth(next.getMonth() + direction)
      else if (mode === 'week') next.setDate(next.getDate() + direction * 7)
      else next.setDate(next.getDate() + direction * 30)
      return next
    })
  }

  const heading = mode === 'month'
    ? new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(anchor)
    : mode === 'week'
      ? `${range.from.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${range.to.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`
      : `Next 30 days · ${anchor.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`

  const activateEvent = (event: CalendarEvent) => {
    if (event.type === 'meeting') onOpenMeeting(event.id)
    else setSelectedEvent(event)
  }

  return (
    <section className="calendar-workspace panel">
      <header className="calendar-toolbar">
        <div className="calendar-heading">
          <span className="collab-icon-tile"><CalendarDays size={18} /></span>
          <div><p className="collab-eyebrow">COLLABORATION CALENDAR</p><h2>{heading}</h2></div>
        </div>
        <div className="calendar-controls">
          <div className="calendar-mode-switch" role="group" aria-label="Calendar view">
            {(['month', 'week', 'agenda'] as const).map((value) => <button key={value} className={mode === value ? 'calendar-mode-active' : ''} onClick={() => setMode(value)}>{value}</button>)}
          </div>
          <button className="icon-action" aria-label="Previous calendar range" onClick={() => move(-1)}><ChevronLeft size={16} /></button>
          <button className="icon-action" aria-label="Next calendar range" onClick={() => move(1)}><ChevronRight size={16} /></button>
          <button className="calendar-today-button" onClick={() => setAnchor(new Date())}>Today</button>
        </div>
      </header>

      <div className="calendar-legend">
        <span><i className="event-dot meeting-dot" /> Meetings</span>
        <span><i className="event-dot project-dot" /> Project deadlines</span>
        <span><i className="event-dot action-dot" /> Action item deadlines</span>
        <small>Meeting times shown in each meeting’s timezone.</small>
      </div>

      {error && <div className="collab-inline-error" role="alert"><AlertCircle size={15} />{error}<button onClick={() => setRetryCount((current) => current + 1)}>Retry</button></div>}
      {loading ? <div className="collab-loading"><LoaderCircle size={18} className="collab-spin" />Loading calendar…</div>
        : mode === 'agenda' ? (
          <div className="calendar-agenda-list">
            {visibleEvents.length ? visibleEvents.map((event) => <button className={`agenda-event-row event-${event.type}`} key={`${event.type}-${event.id}`} onClick={() => activateEvent(event)}>
              <span className="agenda-date-chip"><strong>{dateOnly(eventDateKey(event)).getDate()}</strong><small>{dateOnly(eventDateKey(event)).toLocaleDateString(undefined, { month: 'short' })}</small></span>
              <span className="agenda-event-copy"><strong>{event.title}</strong><small>{event.type === 'meeting' ? `${displayTime(event)} · ${event.timezone}` : event.type === 'project_deadline' ? 'Project deadline' : `Task due · ${event.status}`}</small></span>
              <span className="agenda-event-tag">{event.type.replace('_', ' ')}</span>
            </button>) : <div className="calendar-empty"><CalendarDays size={22} /><strong>No events in this range</strong><span>Scheduled meetings, project deadlines, and task due dates will show here.</span></div>}
          </div>
        ) : (
          <div className={`calendar-grid calendar-${mode}`}>
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => <div className="calendar-weekday" key={day}>{day}</div>)}
            {days.map((day) => {
              const key = localDateKey(day)
              const dayEvents = visibleEvents.filter((event) => eventDateKey(event) === key)
              const isOutsideMonth = mode === 'month' && day.getMonth() !== anchor.getMonth()
              const isToday = key === localDateKey(new Date())
              return <div className={`calendar-day-cell ${isOutsideMonth ? 'calendar-outside-month' : ''} ${isToday ? 'calendar-today' : ''}`} key={key}>
                <span className="calendar-day-number">{day.getDate()}</span>
                <div className="calendar-day-events">{dayEvents.slice(0, mode === 'month' ? 3 : 6).map((event) => <button className={`calendar-event event-${event.type}`} title={`${event.title} · ${displayTime(event)}`} key={`${event.type}-${event.id}`} onClick={() => activateEvent(event)}><i className="event-dot" /><span>{mode === 'week' && event.type === 'meeting' ? `${displayTime(event)} ` : ''}{event.title}</span></button>)}
                  {dayEvents.length > (mode === 'month' ? 3 : 6) && <span className="calendar-more-events">+{dayEvents.length - (mode === 'month' ? 3 : 6)} more</span>}
                </div>
              </div>
            })}
            {!visibleEvents.length && <div className="calendar-grid-empty">No events scheduled in this range yet.</div>}
          </div>
        )}

      {selectedEvent && <div className="calendar-event-popover" role="dialog" aria-label="Calendar event details">
        <button className="calendar-popover-close" onClick={() => setSelectedEvent(null)} aria-label="Close event details">×</button>
        <span className={`agenda-event-tag`}>{selectedEvent.type.replace('_', ' ')}</span>
        <strong>{selectedEvent.title}</strong>
        <span>{dateOnly(eventDateKey(selectedEvent)).toLocaleDateString(undefined, { dateStyle: 'full' })}</span>
        {selectedEvent.related_title && <small>{selectedEvent.related_title}</small>}
      </div>}
    </section>
  )
}
