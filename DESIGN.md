# Event RSVP Manager Design

## Step 01 - Choose the setup

This design assumes the provided scaffold:

- Backend: Spring Boot 4, Spring MVC, Spring Data JPA, PostgreSQL
- Frontend: React 19 style single-page app written in TypeScript with Vite
- Deployment model for this task: one backend process, one frontend process, one PostgreSQL database
- Identity model for this task: lightweight token-based access rather than full user accounts

Reason for this setup: it matches the starter repo, keeps the scope aligned with the task, and is sufficient to model host and invitee permissions plus waitlist behavior.

## Step 02 - Capture the raw feature brief

- A user can create an event with title, description, date/time, location, and optional max capacity.
- The creator becomes the host of the event.
- The host can invite people by email.
- Each invitee receives a unique link and can respond Yes, No, or Maybe.
- The host sees a live attendance dashboard with counts and a list of attendees.
- If max capacity is reached, new Yes RSVPs go to a waitlist.
- If a confirmed attendee changes from Yes to No, the first waitlisted attendee is automatically promoted.
- The host can cancel the event or close it to further responses at any time.
- Invitees can change their RSVP until the event start time.
- After the event start time, all RSVPs are locked.

## Step 03 - Write the problem statement

Hosts need a simple way to manage event attendance without manually tracking invitations, capacity, and changing RSVP responses. Invitees need a low-friction way to respond and update their response before the event starts. The system must enforce capacity limits, preserve a fair waitlist order, and prevent invalid state changes after the event starts or after the host closes or cancels the event.

## Step 04 - Define goals and non-goals

### Goals

- Let a host create an event and invite people by email.
- Let each invitee respond through a unique invitation link without creating an account.
- Show the host current RSVP counts and detailed invitation status.
- Enforce max capacity through confirmed attendance plus waitlist behavior.
- Automatically promote the earliest eligible waitlisted invitee when capacity becomes available.
- Lock RSVP changes after event start time.
- Let the host close responses or cancel the event.

### Non-goals

- Full authentication and user account management
- Actual outbound email delivery infrastructure
- Calendar integration
- Recurring events
- Rich analytics, reminders, or notifications
- Editing core event details after creation
- Multi-host collaboration
- Hard real-time websocket updates

## Step 05 - Capture context and constraints

### Context

- The repository is a scaffold with minimal backend code and a placeholder frontend.
- PostgreSQL is available locally and configured as the system of record.
- The application is expected to run locally for reviewer evaluation.

### Constraints

- Implementation should fit cleanly into the provided Spring Boot and React scaffold.
- The design should be understandable by reviewers before they read the code.
- The solution must explicitly model Event and RSVP state, invariants, trust boundaries, and concurrency.
- The task is best served by a simple operational model rather than production-grade infrastructure.

## Step 06 - Separate facts, assumptions, and open questions

### Facts

- Hosts create events with title, description, date/time, location, and optional max capacity.
- Invitees respond with Yes, No, or Maybe.
- Capacity overflow for Yes becomes waitlist.
- Waitlist promotion is automatic when a confirmed Yes becomes No and capacity is available.
- Hosts can cancel events or close responses.
- Invitees can change their RSVP before the event starts.
- All RSVPs lock after the event start time.

### Assumptions

- Each invitation is for one person and is identified by a unique response token.
- Invitees are represented primarily by email plus optional display name entered at response time.
- Host access is scoped to a per-event host token rather than a general login system.
- Waitlist promotion order is FIFO by the time an invitee first enters the waitlist.
- A closed event still allows the host to view the dashboard, but invitees cannot change responses.
- A canceled event blocks all future invitee actions and is visible as canceled to host and invitees.
- Event date/time is stored in UTC in the backend and rendered in local browser time in the frontend.
- For this task, "live dashboard" means refreshed fetches on the frontend, not push-based realtime.

### Open questions

- Should the host be able to edit event details after creation?
- Should waitlisted invitees receive a different visible status than a plain Yes response?
- Should Maybe responses count toward capacity forecasting in any host summary metric?
- Should the system support reinviting or deleting an invitation?
- Should duplicate invitee emails within one event be rejected or merged?

## Step 07 - Identify actors and workflows

### Actors

- Host: creates the event, invites people, closes responses, cancels the event, views dashboard
- Invitee: opens unique link, reviews event details, submits or changes RSVP before lock conditions
- System: enforces invariants, determines waitlist placement, performs automatic promotion

### Core workflows

#### Workflow A: Host creates an event

1. Host enters title, description, start time, location, and optional max capacity.
2. System validates required fields and that start time is in the future.
3. System creates the event in `OPEN` state and generates a host token.
4. System returns the host dashboard URL/token context.

#### Workflow B: Host adds invitations

1. Host submits one or more invitee emails.
2. System validates email format and rejects duplicates within the same request and event.
3. System creates one invitation per email with a unique invite token and initial RSVP status `PENDING`.
4. System returns invite links for host sharing.

#### Workflow C: Invitee responds

1. Invitee opens the unique invite link.
2. System loads event summary and invitation state by token.
3. Invitee selects Yes, No, or Maybe.
4. System checks event lock rules.
5. If response is Yes and capacity is available, system sets RSVP status `CONFIRMED`.
6. If response is Yes and capacity is full, system sets RSVP status `WAITLISTED` and records waitlist position.
7. If response is No or Maybe, system stores that status directly.

#### Workflow D: Invitee changes RSVP before lock

1. Invitee revisits the unique link.
2. System validates that the event is still mutable for invitees.
3. System applies the new response.
4. If a confirmed Yes changes to No or Maybe, system checks whether a waitlisted invitee can be promoted.
5. System returns the updated invitation state.

#### Workflow E: Host closes or cancels the event

1. Host opens the dashboard with host token.
2. Host chooses close responses or cancel event.
3. System validates current event state.
4. System transitions the event state and blocks future invitee mutations accordingly.

#### Workflow F: Host views attendance dashboard

1. Host loads the dashboard.
2. System returns event details, counts by RSVP category, and invitation rows.
3. Host sees who is confirmed, waitlisted, maybe, no, or pending.

## Step 08 - Define invariants

### Invariant I1: Capacity cap

At any time, the number of invitations with RSVP state `CONFIRMED` for an event must be less than or equal to the event max capacity when max capacity is set.

### Invariant I2: Lock after start

Once current time is at or after the event start time, invitees cannot mutate RSVP state.

### Invariant I3: Host closure lock

When an event is `CLOSED`, invitees cannot mutate RSVP state, but host read access remains allowed.

### Invariant I4: Cancel terminality

When an event is `CANCELLED`, invitees cannot mutate RSVP state and the event cannot return to `OPEN` or `CLOSED`.

### Invariant I5: One invitation per email per event

An event cannot contain more than one active invitation for the same normalized email address.

### Invariant I6: Waitlist fairness

When capacity becomes available, the earliest waitlisted invitation for that event is promoted first.

### Invariant I7: Waitlist promotion correctness

A waitlisted invitation may be promoted only if the event is mutable for invitees and confirmed count is below capacity.

### Invariant I8: RSVP state consistency

Each invitation has exactly one RSVP state at a time, and the stored state must be compatible with event state and capacity rules.

## Step 09 - Generate first-pass architecture

### Backend

- `EventController`: host creation, dashboard read, invite creation, close/cancel actions
- `InvitationController`: invitee read and RSVP mutation by invite token
- `EventService`: orchestrates event lifecycle rules
- `InvitationService`: applies RSVP transitions, waitlist placement, and promotion logic
- `EventRepository` and `InvitationRepository`: persistence access
- PostgreSQL: source of truth for events and invitations

### Frontend

- Host view: event creation form, invite management, attendance dashboard
- Invitee view: invitation summary and RSVP action panel
- API client layer: fetch wrappers for host and invitee endpoints

### Data flow

1. Frontend calls REST endpoints.
2. Controllers validate shape and delegate to services.
3. Services enforce invariants and write through repositories.
4. Services return DTOs for host or invitee views.

## Step 10 - Define data ownership and state model

### Event aggregate ownership

The Event aggregate owns:

- Event metadata: title, description, location, start time, optional max capacity
- Event lifecycle state
- Host access token

### Invitation ownership

Each Invitation belongs to exactly one Event and owns:

- Invitee email
- Invite token
- Invitee display name
- Current RSVP state
- Waitlist sequence metadata
- Response timestamps

### Event state machine

`OPEN -> CLOSED`

`OPEN -> CANCELLED`

`CLOSED -> CANCELLED`

Terminal state: `CANCELLED`

Behavior:

- `OPEN`: invitees may respond subject to time lock and capacity rules
- `CLOSED`: invitees cannot respond, host can still view dashboard
- `CANCELLED`: invitees cannot respond, host and invitee views show canceled status

### RSVP state machine

Initial state: `PENDING`

Possible transitions before lock:

- `PENDING -> CONFIRMED`
- `PENDING -> WAITLISTED`
- `PENDING -> NO`
- `PENDING -> MAYBE`
- `CONFIRMED -> NO`
- `CONFIRMED -> MAYBE`
- `WAITLISTED -> NO`
- `WAITLISTED -> MAYBE`
- `WAITLISTED -> CONFIRMED` through automatic promotion
- `NO -> CONFIRMED`
- `NO -> WAITLISTED`
- `NO -> MAYBE`
- `MAYBE -> CONFIRMED`
- `MAYBE -> WAITLISTED`
- `MAYBE -> NO`

State derivation rules:

- User chooses "Yes" -> resulting state is `CONFIRMED` if capacity available, otherwise `WAITLISTED`
- User chooses "No" -> resulting state is `NO`
- User chooses "Maybe" -> resulting state is `MAYBE`

## Step 11 - Add trust boundaries and security notes

### Trust boundaries

- Host boundary: possession of the host token grants authority to view and manage one event
- Invitee boundary: possession of an invite token grants authority to view and mutate one invitation subject to event lock rules
- Backend boundary: only backend services may enforce capacity, waitlist order, and event state transitions
- Database boundary: only backend writes to PostgreSQL

### Security notes

- Tokens must be hard to guess and generated with sufficient randomness.
- Host endpoints must always scope reads and writes by host token and event id together.
- Invitee endpoints must never trust client-submitted event or invitation identifiers when a token is already present.
- Frontend must treat host token and invite token as secrets and avoid exposing them outside the relevant URL flow.
- Input validation should normalize emails and reject malformed values.
- The system should avoid leaking full invitee lists to invitees.

## Step 12 - Add concurrency and correctness notes

### Concurrency scenario: two simultaneous Yes RSVPs for the last spot

Problem:

- Event capacity is 10.
- Confirmed count is 9.
- Two invitees submit Yes at nearly the same time.

Required outcome:

- Exactly one becomes `CONFIRMED`.
- The other becomes `WAITLISTED`.
- Confirmed count never exceeds 10.

Design approach:

- Treat RSVP mutation as a transaction.
- Lock the event row for update during RSVP evaluation and mutation.
- Recompute confirmed count inside the transaction.
- Apply the new state based on the locked, current count.

### Additional correctness cases

- If a confirmed attendee changes to No while waitlist exists, promotion runs in the same transaction.
- Promotion must skip invitations that are no longer waitlisted by the time the transaction examines them.
- If event start time has passed during request processing, mutation must fail rather than partially apply.
- Closing or canceling the event must be serialized with invitee responses through the same event-level lock.

## Step 13 - Add scalability and multi-tenancy notes

### Scalability

- This task targets a single-node deployment with PostgreSQL-backed consistency.
- Read volumes are expected to be low to moderate.
- Polling-based dashboard refresh is acceptable for this stage.
- Indexes should exist on host token, invite token, event id, normalized email, and waitlist ordering columns.

### Multi-tenancy

- No cross-customer tenancy model is needed for this task.
- Each event is an isolated unit of access through tokens.
- If expanded later, tenant ownership could be introduced at the event level without changing invitation semantics.

## Step 14 - Add risks and failure notes

### Product risks

- Token-only access is simple but weaker than authenticated accounts if links are forwarded.
- Users may interpret Yes as confirmed even when they are actually waitlisted unless the UI is explicit.

### Technical risks

- Waitlist promotion logic can become inconsistent if not kept transactional.
- Event and invitation state transitions can drift if business rules are spread across controllers instead of centralized services.
- Time zone handling can confuse users if the UI and API do not clearly communicate local versus stored time.

### Failure notes

- Database failure makes the system unavailable because PostgreSQL is the system of record.
- Duplicate invite submissions should fail gracefully with clear validation errors.
- Invalid or expired tokens should return not found or unauthorized style errors without leaking event existence broadly.

## Step 15 - Generate alternatives and tradeoffs

### Alternative A: Full user accounts for hosts and invitees

Pros:

- Stronger identity and auditability

Cons:

- Much larger scope and distracts from the RSVP domain

Decision:

- Rejected for this task in favor of lightweight host and invite tokens

### Alternative B: Separate RSVP intent and derived attendance status

Description:

- Store user choice as Yes/No/Maybe separately from fulfillment status Confirmed/Waitlisted

Pros:

- More expressive model for analytics and messaging

Cons:

- More complex UI and state model for a small task

Decision:

- Rejected for now in favor of a single stored RSVP status with explicit waitlisted state

### Alternative C: Websocket live dashboard

Pros:

- Immediate host updates

Cons:

- Additional infrastructure and complexity not needed for the evaluation

Decision:

- Rejected in favor of polling or manual refresh

## Step 16 - Add rollout / migration notes

- No existing RSVP domain data is present, so rollout is greenfield.
- Database schema can be created through JPA on startup for this task.
- API and frontend can be introduced together without backward compatibility obligations.
- If later replacing token-only access with authenticated accounts, a migration path would need host ownership and invitation authorization redesign.

## Step 17 - Assemble the first complete design draft

The Event RSVP Manager will use PostgreSQL as the source of truth and expose two bounded access surfaces: host management by host token and invitee response by invite token. The core domain consists of an `Event` aggregate with lifecycle states `OPEN`, `CLOSED`, and `CANCELLED`, and `Invitation` records with RSVP states `PENDING`, `CONFIRMED`, `WAITLISTED`, `NO`, and `MAYBE`.

Business correctness centers on eight invariants:

- capacity cap
- lock after start
- host closure lock
- cancel terminality
- one invitation per email per event
- waitlist fairness
- waitlist promotion correctness
- RSVP state consistency

Concurrency-sensitive RSVP updates will execute inside database transactions that lock the parent event row, recompute confirmed capacity, and then apply response or promotion logic. This ensures that simultaneous Yes responses cannot overbook the event and that waitlist promotion is deterministic.

The frontend will offer two simple experiences:

- host dashboard for create event, add invitees, view counts, close responses, cancel event
- invitee page for viewing event details and submitting or changing RSVP through a unique link

This design intentionally excludes account systems, email infrastructure, recurring events, and advanced realtime features so the implementation remains focused on the correctness of event state, RSVP state, and waitlist handling.

## Step 18 - Run the pre-review weakness check

### Review against definition of success

- Clear problem statement: yes
- Bounded scope with non-goals: yes
- Facts, assumptions, and open questions separated: yes
- Explicit workflows for host, invitee, and system: yes
- Named invariants: yes
- Architecture boundaries: yes
- State ownership and state machines: yes
- Trust, concurrency, and scale treatment: yes
- Risks and tradeoffs visible: yes
- Open questions listed: yes

### Weaknesses noticed before implementation

- The design does not yet resolve whether host event editing is allowed later, so implementation should avoid assuming edit support.
- Token-only access is acceptable for the task but would not be sufficient for a production multi-user product.
- The single RSVP status model is intentionally simpler than a dual intent/fulfillment model and may limit future analytics.
- Polling is good enough for "live" in this task, but reviewers may still expect clear refresh behavior in the UI.

### Pre-review conclusion

This draft is strong enough to guide implementation because the problem, invariants, state machines, and concurrency rules are explicit. The main remaining discipline for implementation is to keep all state transition logic centralized in the backend service layer.
