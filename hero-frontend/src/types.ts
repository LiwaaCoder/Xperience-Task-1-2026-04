export type EventStatus = 'OPEN' | 'CLOSED' | 'CANCELLED'

export type InvitationStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'WAITLISTED'
  | 'NO'
  | 'MAYBE'

export interface CreateEventRequest {
  title: string
  description: string
  location: string
  startsAt: string
  maxCapacity: number | null
}

export interface CreateEventResponse {
  eventId: number
  hostToken: string
}

export interface Counts {
  pending: number
  confirmed: number
  waitlisted: number
  no: number
  maybe: number
}

export interface HostInvitationView {
  invitationId: number
  email: string
  displayName: string | null
  status: InvitationStatus
  respondedAt: string | null
  waitlistedAt: string | null
  inviteToken: string
}

export interface HostDashboardResponse {
  eventId: number
  title: string
  description: string
  location: string
  startsAt: string
  maxCapacity: number | null
  status: EventStatus
  counts: Counts
  invitations: HostInvitationView[]
  inviteesLocked: boolean
}

export interface AddInvitationsResponse {
  invitations: {
    invitationId: number
    email: string
    inviteToken: string
  }[]
}

export interface InvitationViewResponse {
  invitationId: number
  inviteToken: string
  email: string
  displayName: string | null
  status: InvitationStatus
  canRespond: boolean
  lockReason: string | null
  event: {
    eventId: number
    title: string
    description: string
    location: string
    startsAt: string
    maxCapacity: number | null
    status: EventStatus
  }
}
