package com.xperience.hero.invitation;

import java.time.Clock;
import java.time.Instant;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.xperience.hero.api.ApiModels.InvitationViewResponse;
import com.xperience.hero.api.ApiModels.InviteeEventView;
import com.xperience.hero.api.ApiModels.SubmitResponseRequest;
import com.xperience.hero.event.EventEntity;
import com.xperience.hero.event.EventRepository;

@Service
public class InvitationService {

    private final InvitationRepository invitationRepository;
    private final EventRepository eventRepository;
    private final Clock clock;

    public InvitationService(
        InvitationRepository invitationRepository,
        EventRepository eventRepository,
        Clock clock
    ) {
        this.invitationRepository = invitationRepository;
        this.eventRepository = eventRepository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public InvitationViewResponse getInvitation(String inviteToken) {
        InvitationEntity invitation = invitationRepository.findByInviteToken(inviteToken)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation not found."));
        return toInvitationView(invitation, Instant.now(clock));
    }

    @Transactional
    public InvitationViewResponse submitResponse(String inviteToken, SubmitResponseRequest request) {
        InvitationEntity invitation = invitationRepository.findByInviteToken(inviteToken)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation not found."));

        EventEntity event = eventRepository.findByIdForUpdate(invitation.getEvent().getId())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Event not found."));

        Instant now = Instant.now(clock);
        if (InvitationServiceSupport.inviteesLocked(event, now)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, InvitationServiceSupport.lockReason(event, now));
        }

        InvitationStatus previousStatus = invitation.getStatus();
        InvitationStatus nextStatus = resolveRequestedStatus(event, invitation, request.response());

        String displayName = normalizeDisplayName(request.displayName());
        if (displayName != null) {
            invitation.setDisplayName(displayName);
        }

        applyStatusTransition(invitation, nextStatus, now);
        event.setUpdatedAt(now);

        if (previousStatus == InvitationStatus.CONFIRMED && nextStatus != InvitationStatus.CONFIRMED) {
            promoteNextWaitlisted(event, now);
        }

        invitation.setUpdatedAt(now);
        return toInvitationView(invitation, now);
    }

    private InvitationStatus resolveRequestedStatus(EventEntity event, InvitationEntity invitation, String requestedResponse) {
        String normalized = requestedResponse.trim().toUpperCase();
        return switch (normalized) {
            case "YES" -> resolveYesStatus(event, invitation);
            case "NO" -> InvitationStatus.NO;
            case "MAYBE" -> InvitationStatus.MAYBE;
            default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Response must be YES, NO, or MAYBE.");
        };
    }

    private InvitationStatus resolveYesStatus(EventEntity event, InvitationEntity invitation) {
        if (invitation.getStatus() == InvitationStatus.CONFIRMED) {
            return InvitationStatus.CONFIRMED;
        }
        if (event.getMaxCapacity() == null) {
            return InvitationStatus.CONFIRMED;
        }

        long confirmedCount = invitationRepository.countByEventIdAndStatus(event.getId(), InvitationStatus.CONFIRMED);
        if (confirmedCount < event.getMaxCapacity()) {
            return InvitationStatus.CONFIRMED;
        }
        return InvitationStatus.WAITLISTED;
    }

    private void applyStatusTransition(InvitationEntity invitation, InvitationStatus nextStatus, Instant now) {
        invitation.setStatus(nextStatus);
        invitation.setRespondedAt(now);
        if (nextStatus == InvitationStatus.WAITLISTED) {
            if (invitation.getWaitlistedAt() == null) {
                invitation.setWaitlistedAt(now);
            }
        } else {
            invitation.setWaitlistedAt(null);
        }
    }

    private void promoteNextWaitlisted(EventEntity event, Instant now) {
        if (InvitationServiceSupport.inviteesLocked(event, now) || event.getMaxCapacity() == null) {
            return;
        }

        long confirmedCount = invitationRepository.countByEventIdAndStatus(event.getId(), InvitationStatus.CONFIRMED);
        while (confirmedCount < event.getMaxCapacity()) {
            InvitationEntity next = invitationRepository
                .findFirstByEventIdAndStatusOrderByWaitlistedAtAscIdAsc(event.getId(), InvitationStatus.WAITLISTED)
                .orElse(null);
            if (next == null) {
                return;
            }
            next.setStatus(InvitationStatus.CONFIRMED);
            next.setWaitlistedAt(null);
            next.setRespondedAt(now);
            next.setUpdatedAt(now);
            confirmedCount++;
        }
    }

    private InvitationViewResponse toInvitationView(InvitationEntity invitation, Instant now) {
        EventEntity event = invitation.getEvent();
        boolean canRespond = !InvitationServiceSupport.inviteesLocked(event, now);
        return new InvitationViewResponse(
            invitation.getId(),
            invitation.getInviteToken(),
            invitation.getEmail(),
            invitation.getDisplayName(),
            invitation.getStatus(),
            canRespond,
            canRespond ? null : InvitationServiceSupport.lockReason(event, now),
            new InviteeEventView(
                event.getId(),
                event.getTitle(),
                event.getDescription(),
                event.getLocation(),
                event.getStartsAt(),
                event.getMaxCapacity(),
                event.getStatus()
            )
        );
    }

    private String normalizeDisplayName(String displayName) {
        if (displayName == null) {
            return null;
        }
        String trimmed = displayName.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
