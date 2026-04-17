package com.xperience.hero.invitation;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InvitationRepository extends JpaRepository<InvitationEntity, Long> {

    @EntityGraph(attributePaths = "event")
    Optional<InvitationEntity> findByInviteToken(String inviteToken);

    boolean existsByEventIdAndNormalizedEmail(Long eventId, String normalizedEmail);

    long countByEventIdAndStatus(Long eventId, InvitationStatus status);

    List<InvitationEntity> findAllByEventIdOrderByCreatedAtAsc(Long eventId);

    Optional<InvitationEntity> findFirstByEventIdAndStatusOrderByWaitlistedAtAscIdAsc(Long eventId, InvitationStatus status);
}
