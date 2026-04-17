import { startTransition, useEffect, useState, type FormEvent } from 'react'
import './App.css'
import {
  addInvitations,
  cancelEvent,
  closeEvent,
  createEvent,
  getHostDashboard,
  getInvitation,
  submitInvitationResponse,
} from './services/eventApi'
import type {
  HostDashboardResponse,
  InvitationStatus,
  InvitationViewResponse,
} from './types'

type RouteState =
  | { kind: 'landing' }
  | { kind: 'host'; eventId: number; hostToken: string }
  | { kind: 'invite'; inviteToken: string }

const initialCreateForm = {
  title: '',
  description: '',
  location: '',
  startsAt: '',
  maxCapacity: '',
}

function readRoute(): RouteState {
  const params = new URLSearchParams(window.location.search)
  const inviteToken = params.get('invite')
  if (inviteToken) {
    return { kind: 'invite', inviteToken }
  }

  const hostEvent = params.get('hostEvent')
  const hostToken = params.get('hostToken')
  if (hostEvent && hostToken) {
    return { kind: 'host', eventId: Number(hostEvent), hostToken }
  }

  return { kind: 'landing' }
}

function formatDate(iso: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso))
}

function buildInviteLink(inviteToken: string) {
  return `${window.location.origin}?invite=${encodeURIComponent(inviteToken)}`
}

function statusCopy(status: InvitationStatus) {
  switch (status) {
    case 'CONFIRMED':
      return 'You have a confirmed seat.'
    case 'WAITLISTED':
      return 'You are on the waitlist right now.'
    case 'NO':
      return 'You have declined this event.'
    case 'MAYBE':
      return 'You are marked as maybe.'
    case 'PENDING':
      return 'You have not responded yet.'
  }
}

function App() {
  const [route, setRoute] = useState<RouteState>(() => readRoute())
  const [createForm, setCreateForm] = useState(initialCreateForm)
  const [createError, setCreateError] = useState('')
  const [createLoading, setCreateLoading] = useState(false)

  const [hostData, setHostData] = useState<HostDashboardResponse | null>(null)
  const [hostError, setHostError] = useState('')
  const [hostLoading, setHostLoading] = useState(false)
  const [inviteBatch, setInviteBatch] = useState('')
  const [inviteMessage, setInviteMessage] = useState('')
  const [inviteError, setInviteError] = useState('')
  const [inviteLoading, setInviteLoading] = useState(false)
  const [hostActionLoading, setHostActionLoading] = useState(false)

  const [invitation, setInvitation] = useState<InvitationViewResponse | null>(null)
  const [inviteeError, setInviteeError] = useState('')
  const [inviteeLoading, setInviteeLoading] = useState(false)
  const [displayName, setDisplayName] = useState('')
  const [selectedResponse, setSelectedResponse] = useState<'YES' | 'NO' | 'MAYBE'>('YES')
  const [submitLoading, setSubmitLoading] = useState(false)
  const [submitMessage, setSubmitMessage] = useState('')

  useEffect(() => {
    const onPopState = () => setRoute(readRoute())
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    if (route.kind !== 'host') {
      return
    }

    setHostLoading(true)
    setHostError('')
    getHostDashboard(route.eventId, route.hostToken)
      .then((data) => {
        setHostData(data)
      })
      .catch((error: Error) => {
        setHostError(error.message)
      })
      .finally(() => setHostLoading(false))
  }, [route])

  useEffect(() => {
    if (route.kind !== 'invite') {
      return
    }

    setInviteeLoading(true)
    setInviteeError('')
    setSubmitMessage('')
    getInvitation(route.inviteToken)
      .then((data) => {
        setInvitation(data)
        setDisplayName(data.displayName ?? '')
        setSelectedResponse(
          data.status === 'NO' ? 'NO' : data.status === 'MAYBE' ? 'MAYBE' : 'YES',
        )
      })
      .catch((error: Error) => {
        setInviteeError(error.message)
      })
      .finally(() => setInviteeLoading(false))
  }, [route])

  function updateRoute(next: RouteState) {
    const params = new URLSearchParams()
    if (next.kind === 'host') {
      params.set('hostEvent', String(next.eventId))
      params.set('hostToken', next.hostToken)
    }
    if (next.kind === 'invite') {
      params.set('invite', next.inviteToken)
    }

    const query = params.toString()
    const nextUrl = query ? `?${query}` : window.location.pathname
    startTransition(() => {
      window.history.pushState({}, '', nextUrl)
      setRoute(next)
    })
  }

  async function handleCreateEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setCreateLoading(true)
    setCreateError('')

    try {
      const payload = {
        title: createForm.title.trim(),
        description: createForm.description.trim(),
        location: createForm.location.trim(),
        startsAt: new Date(createForm.startsAt).toISOString(),
        maxCapacity: createForm.maxCapacity
          ? Number(createForm.maxCapacity)
          : null,
      }

      const response = await createEvent(payload)
      setCreateForm(initialCreateForm)
      updateRoute({
        kind: 'host',
        eventId: response.eventId,
        hostToken: response.hostToken,
      })
    } catch (error) {
      setCreateError((error as Error).message)
    } finally {
      setCreateLoading(false)
    }
  }

  async function refreshHostDashboard() {
    if (route.kind !== 'host') {
      return
    }

    setHostLoading(true)
    setHostError('')
    try {
      const data = await getHostDashboard(route.eventId, route.hostToken)
      setHostData(data)
    } catch (error) {
      setHostError((error as Error).message)
    } finally {
      setHostLoading(false)
    }
  }

  async function handleInviteSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (route.kind !== 'host') {
      return
    }

    const emails = inviteBatch
      .split(/[\n,;]+/)
      .map((value) => value.trim())
      .filter(Boolean)

    if (emails.length === 0) {
      setInviteError('Add at least one email address before sending invitations.')
      return
    }

    setInviteLoading(true)
    setInviteError('')
    setInviteMessage('')
    try {
      const response = await addInvitations(route.eventId, route.hostToken, emails)
      setInviteBatch('')
      setInviteMessage(`Created ${response.invitations.length} invitation link(s).`)
      await refreshHostDashboard()
    } catch (error) {
      setInviteError((error as Error).message)
    } finally {
      setInviteLoading(false)
    }
  }

  async function handleHostAction(action: 'close' | 'cancel') {
    if (route.kind !== 'host') {
      return
    }

    const confirmed = window.confirm(
      action === 'close'
        ? 'Close responses for this event?'
        : 'Cancel this event? This cannot be undone in the current UI.',
    )

    if (!confirmed) {
      return
    }

    setHostActionLoading(true)
    setHostError('')
    try {
      const data =
        action === 'close'
          ? await closeEvent(route.eventId, route.hostToken)
          : await cancelEvent(route.eventId, route.hostToken)
      setHostData(data)
    } catch (error) {
      setHostError((error as Error).message)
    } finally {
      setHostActionLoading(false)
    }
  }

  async function handleInvitationSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (route.kind !== 'invite') {
      return
    }

    setSubmitLoading(true)
    setInviteeError('')
    setSubmitMessage('')
    try {
      const data = await submitInvitationResponse(
        route.inviteToken,
        selectedResponse,
        displayName,
      )
      setInvitation(data)
      setSubmitMessage('Your RSVP has been updated.')
    } catch (error) {
      setInviteeError((error as Error).message)
    } finally {
      setSubmitLoading(false)
    }
  }

  return (
    <main className="app-shell">
      <div className="app-frame">
        <section className="hero-banner">
          <span className="eyebrow">Event RSVP Manager</span>
          <div className="hero-grid">
            <div className="hero-copy">
              <h1>Keep the guest list honest.</h1>
              <p>
                Create events, hand out invitation links, and let the system do
                the awkward math when the last seat disappears. Confirmed,
                waitlisted, locked after start, all in one small flow.
              </p>
            </div>
            <div className="status-panel">
              <div className="mini-card">
                <strong>Host access</strong>
                <span>
                  Create an event, keep the host token in the URL, and manage
                  invites without a full account system.
                </span>
              </div>
              <div className="mini-card">
                <strong>Invitee access</strong>
                <span>
                  Each invite link maps to one invitation, one RSVP state, and
                  one fair waitlist position.
                </span>
              </div>
            </div>
          </div>
        </section>

        <div className="content-grid">
          <div className="stack">
            <section className="panel">
              <h2>Create a new event</h2>
              <form onSubmit={handleCreateEvent}>
                <div className="field-grid">
                  <div className="field">
                    <label htmlFor="title">Title</label>
                    <input
                      id="title"
                      value={createForm.title}
                      onChange={(event) =>
                        setCreateForm((current) => ({
                          ...current,
                          title: event.target.value,
                        }))
                      }
                      placeholder="Spring rooftop mixer"
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="description">Description</label>
                    <textarea
                      id="description"
                      value={createForm.description}
                      onChange={(event) =>
                        setCreateForm((current) => ({
                          ...current,
                          description: event.target.value,
                        }))
                      }
                      placeholder="A short note about the event vibe, timing, or dress code."
                      required
                    />
                  </div>
                  <div className="field-grid two-col">
                    <div className="field">
                      <label htmlFor="location">Location</label>
                      <input
                        id="location"
                        value={createForm.location}
                        onChange={(event) =>
                          setCreateForm((current) => ({
                            ...current,
                            location: event.target.value,
                          }))
                        }
                        placeholder="Tel Aviv Port, Deck B"
                        required
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="startsAt">Start date and time</label>
                      <input
                        id="startsAt"
                        type="datetime-local"
                        value={createForm.startsAt}
                        onChange={(event) =>
                          setCreateForm((current) => ({
                            ...current,
                            startsAt: event.target.value,
                          }))
                        }
                        required
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor="maxCapacity">Max capacity (optional)</label>
                    <input
                      id="maxCapacity"
                      type="number"
                      min="1"
                      value={createForm.maxCapacity}
                      onChange={(event) =>
                        setCreateForm((current) => ({
                          ...current,
                          maxCapacity: event.target.value,
                        }))
                      }
                      placeholder="Leave blank for unlimited"
                    />
                  </div>
                </div>
                <div className="actions">
                  <button className="button primary" disabled={createLoading}>
                    {createLoading ? 'Creating...' : 'Create event'}
                  </button>
                </div>
                {createError ? (
                  <div className="message error">{createError}</div>
                ) : null}
              </form>
            </section>

            {route.kind === 'host' ? (
              <section className="panel">
                <h2>Host controls</h2>
                <div className="actions">
                  <button
                    className="button secondary"
                    onClick={refreshHostDashboard}
                    disabled={hostLoading}
                    type="button"
                  >
                    {hostLoading ? 'Refreshing...' : 'Refresh dashboard'}
                  </button>
                  <button
                    className="button ghost"
                    onClick={() => updateRoute({ kind: 'landing' })}
                    type="button"
                  >
                    Start another event
                  </button>
                </div>
                <div className="meta-list">
                  <span>
                    Host dashboard link:{' '}
                    <a
                      className="table-link"
                      href={`${window.location.origin}?hostEvent=${route.eventId}&hostToken=${route.hostToken}`}
                    >
                      {`${window.location.origin}?hostEvent=${route.eventId}&hostToken=${route.hostToken}`}
                    </a>
                  </span>
                </div>
              </section>
            ) : null}
          </div>

          <div className="stack">
            {route.kind === 'landing' ? (
              <section className="panel">
                <h3>How to use it</h3>
                <div className="meta-list">
                  <span>1. Create an event from the form on the left.</span>
                  <span>
                    2. The app will switch into host mode and keep your host
                    token in the URL.
                  </span>
                  <span>
                    3. Add invitee emails, then share the generated invite links.
                  </span>
                  <span>
                    4. Invitees open their link, RSVP, and the dashboard updates
                    on refresh.
                  </span>
                </div>
              </section>
            ) : null}

            {route.kind === 'host' ? (
              <section className="panel">
                <h3>Invite people</h3>
                <form onSubmit={handleInviteSubmit}>
                  <div className="field">
                    <label htmlFor="inviteBatch">
                      Email list, separated by commas or new lines
                    </label>
                    <textarea
                      id="inviteBatch"
                      value={inviteBatch}
                      onChange={(event) => setInviteBatch(event.target.value)}
                      placeholder="alex@example.com&#10;jordan@example.com"
                    />
                  </div>
                  <div className="actions">
                    <button
                      className="button primary"
                      disabled={inviteLoading}
                      type="submit"
                    >
                      {inviteLoading ? 'Creating links...' : 'Add invitations'}
                    </button>
                    {hostData?.status === 'OPEN' ? (
                      <button
                        className="button secondary"
                        disabled={hostActionLoading}
                        onClick={() => handleHostAction('close')}
                        type="button"
                      >
                        Close responses
                      </button>
                    ) : null}
                    {hostData?.status !== 'CANCELLED' ? (
                      <button
                        className="button warn"
                        disabled={hostActionLoading}
                        onClick={() => handleHostAction('cancel')}
                        type="button"
                      >
                        Cancel event
                      </button>
                    ) : null}
                  </div>
                  {inviteError ? (
                    <div className="message error">{inviteError}</div>
                  ) : null}
                  {inviteMessage ? (
                    <div className="message success">{inviteMessage}</div>
                  ) : null}
                </form>
              </section>
            ) : null}

            {route.kind === 'invite' ? (
              <section className="panel">
                <div className="actions">
                  <button
                    className="button ghost"
                    onClick={() => updateRoute({ kind: 'landing' })}
                    type="button"
                  >
                    Back to event creator
                  </button>
                </div>
              </section>
            ) : null}
          </div>
        </div>

        {route.kind === 'host' ? (
          <section className="stack" style={{ marginTop: 24 }}>
            {hostError ? <div className="message error">{hostError}</div> : null}
            {hostData ? (
              <>
                <section className="panel">
                  <div className="chips">
                    <span className={`chip ${hostData.status}`}>{hostData.status}</span>
                    {hostData.inviteesLocked ? (
                      <span className="chip CLOSED">Invitees locked</span>
                    ) : (
                      <span className="chip OPEN">Invitees active</span>
                    )}
                  </div>
                  <h2>{hostData.title}</h2>
                  <p>{hostData.description}</p>
                  <div className="meta-list">
                    <span>Location: {hostData.location}</span>
                    <span>Starts: {formatDate(hostData.startsAt)}</span>
                    <span>
                      Capacity:{' '}
                      {hostData.maxCapacity == null
                        ? 'Unlimited'
                        : hostData.maxCapacity}
                    </span>
                  </div>
                </section>

                <section className="panel">
                  <h3>Attendance dashboard</h3>
                  <div className="stats">
                    <div className="stat-card">
                      <strong>{hostData.counts.confirmed}</strong>
                      <span>Confirmed</span>
                    </div>
                    <div className="stat-card">
                      <strong>{hostData.counts.waitlisted}</strong>
                      <span>Waitlisted</span>
                    </div>
                    <div className="stat-card">
                      <strong>{hostData.counts.maybe}</strong>
                      <span>Maybe</span>
                    </div>
                    <div className="stat-card">
                      <strong>{hostData.counts.no}</strong>
                      <span>No</span>
                    </div>
                    <div className="stat-card">
                      <strong>{hostData.counts.pending}</strong>
                      <span>Pending</span>
                    </div>
                  </div>
                </section>

                <section className="table-card">
                  <h3>Invitation list</h3>
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Email</th>
                          <th>Name</th>
                          <th>Status</th>
                          <th>Responded</th>
                          <th>Invite link</th>
                        </tr>
                      </thead>
                      <tbody>
                        {hostData.invitations.map((row) => (
                          <tr key={row.invitationId}>
                            <td>{row.email}</td>
                            <td>{row.displayName ?? '—'}</td>
                            <td>
                              <span className={`chip ${row.status}`}>{row.status}</span>
                            </td>
                            <td>
                              {row.respondedAt ? formatDate(row.respondedAt) : '—'}
                            </td>
                            <td>
                              <a
                                className="table-link"
                                href={buildInviteLink(row.inviteToken)}
                              >
                                {buildInviteLink(row.inviteToken)}
                              </a>
                            </td>
                          </tr>
                        ))}
                        {hostData.invitations.length === 0 ? (
                          <tr>
                            <td colSpan={5}>No invitations yet.</td>
                          </tr>
                        ) : null}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            ) : hostLoading ? (
              <div className="message success">Loading host dashboard...</div>
            ) : null}
          </section>
        ) : null}

        {route.kind === 'invite' ? (
          <section className="stack" style={{ marginTop: 24 }}>
            {inviteeError ? <div className="message error">{inviteeError}</div> : null}
            {invitation ? (
              <>
                <section className="panel">
                  <div className="chips">
                    <span className={`chip ${invitation.event.status}`}>
                      {invitation.event.status}
                    </span>
                    <span className={`chip ${invitation.status}`}>
                      {invitation.status}
                    </span>
                  </div>
                  <h2>{invitation.event.title}</h2>
                  <p>{invitation.event.description}</p>
                  <div className="meta-list">
                    <span>Location: {invitation.event.location}</span>
                    <span>Starts: {formatDate(invitation.event.startsAt)}</span>
                    <span>
                      Capacity:{' '}
                      {invitation.event.maxCapacity == null
                        ? 'Unlimited'
                        : invitation.event.maxCapacity}
                    </span>
                    <span>Invitation for: {invitation.email}</span>
                    <span>{statusCopy(invitation.status)}</span>
                  </div>
                </section>

                <section className="panel">
                  <h3>Respond to invitation</h3>
                  <form onSubmit={handleInvitationSubmit}>
                    <div className="field">
                      <label htmlFor="displayName">Your name</label>
                      <input
                        id="displayName"
                        value={displayName}
                        onChange={(event) => setDisplayName(event.target.value)}
                        placeholder="Optional display name"
                      />
                    </div>
                    <div className="response-grid">
                      {[
                        ['YES', 'Yes', 'Take the seat if one is available.'],
                        ['MAYBE', 'Maybe', 'Stay visible without taking capacity.'],
                        ['NO', 'No', 'Release your spot or decline the invite.'],
                      ].map(([value, label, description]) => (
                        <button
                          key={value}
                          className={`response-option ${selectedResponse === value ? 'active' : ''}`}
                          disabled={!invitation.canRespond || submitLoading}
                          onClick={() =>
                            setSelectedResponse(value as 'YES' | 'NO' | 'MAYBE')
                          }
                          type="button"
                        >
                          <strong>{label}</strong>
                          <span>{description}</span>
                        </button>
                      ))}
                    </div>
                    <div className="actions">
                      <button
                        className="button primary"
                        disabled={!invitation.canRespond || submitLoading}
                        type="submit"
                      >
                        {submitLoading ? 'Saving...' : 'Save RSVP'}
                      </button>
                    </div>
                    {invitation.lockReason ? (
                      <div className="message error">{invitation.lockReason}</div>
                    ) : null}
                    {submitMessage ? (
                      <div className="message success">{submitMessage}</div>
                    ) : null}
                  </form>
                </section>
              </>
            ) : inviteeLoading ? (
              <div className="message success">Loading invitation...</div>
            ) : null}
          </section>
        ) : null}
      </div>
    </main>
  )
}

export default App
