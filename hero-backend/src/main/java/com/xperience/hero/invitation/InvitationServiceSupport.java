package com.xperience.hero.invitation;

import java.time.Instant;

import com.xperience.hero.event.EventEntity;
import com.xperience.hero.event.EventStatus;

public final class InvitationServiceSupport {

    private InvitationServiceSupport() {
    }

    public static boolean inviteesLocked(EventEntity event, Instant now) {
        return event.getStatus() != EventStatus.OPEN || !now.isBefore(event.getStartsAt());
    }

    public static String lockReason(EventEntity event, Instant now) {
        if (event.getStatus() == EventStatus.CANCELLED) {
            return "This event has been cancelled.";
        }
        if (event.getStatus() == EventStatus.CLOSED) {
            return "The host has closed responses for this event.";
        }
        if (!now.isBefore(event.getStartsAt())) {
            return "This event has already started, so RSVPs are locked.";
        }
        return null;
    }
}
