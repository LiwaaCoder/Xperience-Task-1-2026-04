import type {
  AddInvitationsResponse,
  CreateEventRequest,
  CreateEventResponse,
  HostDashboardResponse,
  InvitationViewResponse,
} from '../types'

const API_BASE = 'http://localhost:8280/api'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  })

  if (!response.ok) {
    const text = await response.text()
    throw new Error(text || `Request failed with status ${response.status}`)
  }

  return (await response.json()) as T
}

export function createEvent(payload: CreateEventRequest) {
  return request<CreateEventResponse>('/events', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function getHostDashboard(eventId: number, token: string) {
  return request<HostDashboardResponse>(
    `/events/${eventId}/host?token=${encodeURIComponent(token)}`,
  )
}

export function addInvitations(
  eventId: number,
  token: string,
  emails: string[],
) {
  return request<AddInvitationsResponse>(
    `/events/${eventId}/host/invitations?token=${encodeURIComponent(token)}`,
    {
      method: 'POST',
      body: JSON.stringify({ emails }),
    },
  )
}

export function closeEvent(eventId: number, token: string) {
  return request<HostDashboardResponse>(
    `/events/${eventId}/host/close?token=${encodeURIComponent(token)}`,
    {
      method: 'POST',
    },
  )
}

export function cancelEvent(eventId: number, token: string) {
  return request<HostDashboardResponse>(
    `/events/${eventId}/host/cancel?token=${encodeURIComponent(token)}`,
    {
      method: 'POST',
    },
  )
}

export function getInvitation(inviteToken: string) {
  return request<InvitationViewResponse>(
    `/invitations/${encodeURIComponent(inviteToken)}`,
  )
}

export function submitInvitationResponse(
  inviteToken: string,
  response: 'YES' | 'NO' | 'MAYBE',
  displayName: string,
) {
  return request<InvitationViewResponse>(
    `/invitations/${encodeURIComponent(inviteToken)}/response`,
    {
      method: 'POST',
      body: JSON.stringify({
        response,
        displayName,
      }),
    },
  )
}
