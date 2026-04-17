package com.xperience.hero.event;

import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.xperience.hero.api.ApiModels.AddInvitationsRequest;
import com.xperience.hero.api.ApiModels.AddInvitationsResponse;
import com.xperience.hero.api.ApiModels.CreateEventRequest;
import com.xperience.hero.api.ApiModels.CreateEventResponse;
import com.xperience.hero.api.ApiModels.HostDashboardResponse;

import jakarta.validation.Valid;

@RestController
@CrossOrigin(origins = "http://localhost:5171")
@RequestMapping("/api/events")
public class EventController {

    private final EventService eventService;

    public EventController(EventService eventService) {
        this.eventService = eventService;
    }

    @PostMapping
    public CreateEventResponse createEvent(@Valid @RequestBody CreateEventRequest request) {
        return eventService.createEvent(request);
    }

    @GetMapping("/{eventId}/host")
    public HostDashboardResponse getHostDashboard(@PathVariable Long eventId, @RequestParam("token") String token) {
        return eventService.getHostDashboard(eventId, token);
    }

    @PostMapping("/{eventId}/host/invitations")
    public AddInvitationsResponse addInvitations(
        @PathVariable Long eventId,
        @RequestParam("token") String token,
        @Valid @RequestBody AddInvitationsRequest request
    ) {
        return eventService.addInvitations(eventId, token, request.emails());
    }

    @PostMapping("/{eventId}/host/close")
    public HostDashboardResponse closeEvent(@PathVariable Long eventId, @RequestParam("token") String token) {
        return eventService.closeEvent(eventId, token);
    }

    @PostMapping("/{eventId}/host/cancel")
    public HostDashboardResponse cancelEvent(@PathVariable Long eventId, @RequestParam("token") String token) {
        return eventService.cancelEvent(eventId, token);
    }
}
