package com.xperience.hero.api;

import java.time.Instant;
import java.util.List;

import com.xperience.hero.event.EventStatus;
import com.xperience.hero.invitation.InvitationStatus;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Future;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public final class ApiModels {

    private ApiModels() {
    }

    public record CreateEventRequest(
        @NotBlank @Size(max = 120) String title,
        @NotBlank @Size(max = 2000) String description,
        @NotBlank @Size(max = 240) String location,
        @NotNull @Future Instant startsAt,
        @Positive Integer maxCapacity
    ) {
    }

    public record CreateEventResponse(
        Long eventId,
        String hostToken
    ) {
    }

    public record AddInvitationsRequest(
        @NotEmpty List<@Email @NotBlank String> emails
    ) {
    }

    public record AddInvitationsResponse(
        List<InvitationLink> invitations
    ) {
    }

    public record InvitationLink(
        Long invitationId,
        String email,
        String inviteToken
    ) {
    }

    public record HostDashboardResponse(
        Long eventId,
        String title,
        String description,
        String location,
        Instant startsAt,
        Integer maxCapacity,
        EventStatus status,
        Counts counts,
        List<HostInvitationView> invitations,
        boolean inviteesLocked
    ) {
    }

    public record Counts(
        long pending,
        long confirmed,
        long waitlisted,
        long no,
        long maybe
    ) {
    }

    public record HostInvitationView(
        Long invitationId,
        String email,
        String displayName,
        InvitationStatus status,
        Instant respondedAt,
        Instant waitlistedAt,
        String inviteToken
    ) {
    }

    public record InvitationViewResponse(
        Long invitationId,
        String inviteToken,
        String email,
        String displayName,
        InvitationStatus status,
        boolean canRespond,
        String lockReason,
        InviteeEventView event
    ) {
    }

    public record InviteeEventView(
        Long eventId,
        String title,
        String description,
        String location,
        Instant startsAt,
        Integer maxCapacity,
        EventStatus status
    ) {
    }

    public record SubmitResponseRequest(
        @NotBlank String response,
        @Size(max = 120) String displayName
    ) {
    }
}
