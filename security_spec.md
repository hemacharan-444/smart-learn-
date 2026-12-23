# Smart Learn — Security Specification

## Data Invariants
1. Every document in `users`, `subjects`, `topics`, `studySessions`, `revisionTasks`, `quizAttempts`, `recommendations`, and `retentionSnapshots` is strictly owned by a single authenticated, email-verified student (`request.auth.uid`).
2. `users/{userId}` contains PII (`email`) and may only be read, created, or updated by `userId == request.auth.uid`.
3. Every `topic`, `studySession`, `revisionTask`, and `quizAttempt` references a parent `subjectId` (and `topicId` where applicable) that must exist and belong to `request.auth.uid` on creation.
4. `quizAttempts` are immutable once submitted (`allow update: if false;`), preventing retroactive score tampering.
5. `revisionTasks` entering terminal state `completed` or `skipped` cannot be mutated afterwards.
6. All `createdAt` and `updatedAt` timestamps must match `request.time`.
7. All `ownerId` and `uid` fields are immutable after creation.
8. Every `allow list` query enforces `resource.data.ownerId == request.auth.uid` at the rule level.

## Dirty Dozen Adversarial Payloads
1. Cross-user profile read: User A attempts `get /users/userB`.
2. Unverified email write: Authenticated user with `email_verified: false` creates a subject.
3. Identity spoofing on create: User A creates a topic with `ownerId: "userB"`.
4. Shadow field injection: User A creates a subject with extra field `isAdmin: true`.
5. ID poisoning: User A creates a topic with a 200-char ID or invalid characters `bad/id!`.
6. Orphaned topic: User A creates a topic referencing a non-existent `subjectId`.
7. Cross-tenant parent reference: User A creates a topic referencing User B's `subjectId`.
8. Immutable field tampering: User A updates a topic changing `ownerId` or `createdAt`.
9. Client timestamp forgery: User A creates a study session with backdated `createdAt` != `request.time`.
10. Quiz score tampering: User A updates an existing `quizAttempts/{id}` document to change `scorePercent` to `100`.
11. Unbounded array injection: User A submits a `quizAttempts` document with 50 questions (`questions.size() > 15`).
12. Terminal state unlock: User A updates a `revisionTasks` document already marked `completed` back to `pending`.
