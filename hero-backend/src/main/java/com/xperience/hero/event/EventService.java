package com.xperience.hero.event;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.xperience.hero.api.ApiModels.AddInvitationsResponse;
import com.xperience.hero.api.ApiModels.Counts;
import com.xperience.hero.api.ApiModels.CreateEventRequest;
import com.xperience.hero.api.ApiModels.CreateEventResponse;
import com.xperience.hero.api.ApiModels.HostDashboardResponse;
import com.xperience.hero.api.ApiModels.HostInvitationView;
import com.xperience.hero.api.ApiModels.InvitationLink;
import com.xperience.hero.config.TokenGenerator;
import com.xperience.hero.invitation.InvitationEntity;
import com.xperience.hero.invitation.InvitationRepository;
import com.xperience.hero.invitation.InvitationServiceSupport;
import com.xperience.hero.invitation.InvitationStatus;

@Service
public class EventService {

    private final EventRepository eventRepository;
    private final InvitationRepository invitationRepository;
    private final TokenGenerator tokenGenerator;
    private final Clock clock;

    public EventService(
        EventRepository eventRepository,
        InvitationRepository invitationRepository,
        TokenGenerator tokenGenerator,
        Clock clock
    ) {
        this.eventRepository = eventRepository;
        this.invitationRepository = invitationRepository;
        this.tokenGenerator = tokenGenerator;
        this.clock = clock;
    }

    @Transactional
    public CreateEventResponse createEvent(CreateEventRequest request) {
        Instant now = Instant.now(clock);
        EventEntity event = new EventEntity();
        event.setTitle(request.title().trim());
        event.setDescription(request.description().trim());
        event.setLocation(request.location().trim());
        event.setStartsAt(request.startsAt());
        event.setMaxCapacity(request.maxCapacity());
        event.setStatus(EventStatus.OPEN);
        event.setHostToken(tokenGenerator.nextToken());
        event.setCreatedAt(now);
        event.setUpdatedAt(now);
        EventEntity saved = eventRepository.save(event);
        return new CreateEventResponse(saved.getId(), saved.getHostToken());
    }

    @Transactional(readOnly = true)
    public HostDashboardResponse getHostDashboard(Long eventId, String hostToken) {
        EventEntity event = requireHostEvent(eventId, hostToken);
        List<InvitationEntity> invitations = invitationRepository.findAllByEventIdOrderByCreatedAtAsc(eventId);
        return toHostDashboard(event, invitations);
    }

    @Transactional
    public AddInvitationsResponse addInvitations(Long eventId, String hostToken, List<String> emails) {
        EventEntity event = requireHostEventForUpdate(eventId, hostToken);
        if (event.getStatus() != EventStatus.OPEN) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Invitations can only be added while the event is open.");
        }

        Set<String> normalizedInRequest = new HashSet<>();
        List<InvitationLink> links = new ArrayList<>();
        Instant now = Instant.now(clock);

        for (String rawEmail : emails) {
            String email = rawEmail.trim();
            String normalizedEmail = normalizeEmail(email);
            if (!normalizedInRequest.add(normalizedEmail)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Duplicate email in request: " + email);
            }
            if (invitationRepository.existsByEventIdAndNormalizedEmail(eventId, normalizedEmail)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Invitation already exists for: " + email);
            }

            InvitationEntity invitation = new InvitationEntity();
            invitation.setEvent(event);
            invitation.setEmail(email);
            invitation.setNormalizedEmail(normalizedEmail);
            invitation.setInviteToken(tokenGenerator.nextToken());
            invitation.setStatus(InvitationStatus.PENDING);
            invitation.setCreatedAt(now);
            invitation.setUpdatedAt(now);
            InvitationEntity saved = invitationRepository.save(invitation);
            links.add(new InvitationLink(saved.getId(), saved.getEmail(), saved.getInviteToken()));
        }

        event.setUpdatedAt(now);
        return new AddInvitationsResponse(links);
    }

    @Transactional
    public HostDashboardResponse closeEvent(Long eventId, String hostToken) {
        EventEntity event = requireHostEventForUpdate(eventId, hostToken);
        if (event.getStatus() == EventStatus.CANCELLED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cancelled events cannot be closed.");
        }
        event.setStatus(EventStatus.CLOSED);
        event.setUpdatedAt(Instant.now(clock));
        return toHostDashboard(event, invitationRepository.findAllByEventIdOrderByCreatedAtAsc(eventId));
    }

    @Transactional
    public HostDashboardResponse cancelEvent(Long eventId, String hostToken) {
        EventEntity event = requireHostEventForUpdate(eventId, hostToken);
        event.setStatus(EventStatus.CANCELLED);
        event.setUpdatedAt(Instant.now(clock));
        return toHostDashboard(event, invitationRepository.findAllByEventIdOrderByCreatedAtAsc(eventId));
    }

    private EventEntity requireHostEvent(Long eventId, String hostToken) {
        return eventRepository.findByIdAndHostToken(eventId, hostToken)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Event not found for host token."));
    }

    private EventEntity requireHostEventForUpdate(Long eventId, String hostToken) {
        EventEntity locked = eventRepository.findByIdForUpdate(eventId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Event not found."));
        if (!locked.getHostToken().equals(hostToken)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Event not found for host token.");
        }
        return locked;
    }

    private HostDashboardResponse toHostDashboard(EventEntity event, List<InvitationEntity> invitations) {
        Counts counts = buildCounts(invitations);
        List<HostInvitationView> rows = invitations.stream()
            .map(invitation -> new HostInvitationView(
                invitation.getId(),
                invitation.getEmail(),
                invitation.getDisplayName(),
                invitation.getStatus(),
                invitation.getRespondedAt(),
                invitation.getWaitlistedAt(),
                invitation.getInviteToken()
            ))
            .toList();

        return new HostDashboardResponse(
            event.getId(),
            event.getTitle(),
            event.getDescription(),
            event.getLocation(),
            event.getStartsAt(),
            event.getMaxCapacity(),
            event.getStatus(),
            counts,
            rows,
            InvitationServiceSupport.inviteesLocked(event, Instant.now(clock))
        );
    }

    private Counts buildCounts(List<InvitationEntity> invitations) {
        long pending = 0;
        long confirmed = 0;
        long waitlisted = 0;
        long no = 0;
        long maybe = 0;

        for (InvitationEntity invitation : invitations) {
            switch (invitation.getStatus()) {
                case PENDING -> pending++;
                case CONFIRMED -> confirmed++;
                case WAITLISTED -> waitlisted++;
                case NO -> no++;
                case MAYBE -> maybe++;
            }
        }

        return new Counts(pending, confirmed, waitlisted, no, maybe);
    }

    private String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
