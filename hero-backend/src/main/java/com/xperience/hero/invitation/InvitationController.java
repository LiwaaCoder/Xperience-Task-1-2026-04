package com.xperience.hero.invitation;

import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.xperience.hero.api.ApiModels.InvitationViewResponse;
import com.xperience.hero.api.ApiModels.SubmitResponseRequest;

import jakarta.validation.Valid;

@RestController
@CrossOrigin(origins = "http://localhost:5171")
@RequestMapping("/api/invitations")
public class InvitationController {

    private final InvitationService invitationService;

    public InvitationController(InvitationService invitationService) {
        this.invitationService = invitationService;
    }

    @GetMapping("/{inviteToken}")
    public InvitationViewResponse getInvitation(@PathVariable String inviteToken) {
        return invitationService.getInvitation(inviteToken);
    }

    @PostMapping("/{inviteToken}/response")
    public InvitationViewResponse submitResponse(
        @PathVariable String inviteToken,
        @Valid @RequestBody SubmitResponseRequest request
    ) {
        return invitationService.submitResponse(inviteToken, request);
    }
}
