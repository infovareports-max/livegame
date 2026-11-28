# Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. A `UserAccount` document at `/users/{userId}` can only be read or created by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) or the verified bootstrapped admin (`infovareports@gmail.com`). Users can never elevate `role` to `'admin'` on create or update.
2. A `PlayerProfile` document at `/playerProfiles/{userId}` stores persistent game progression without PII (no email), including `mapX`, `mapY`, `buildingLayout`, `dailyQuests`, `diamonds`, `starterDiamondsGranted`, `shieldUntil`, `inventory`, `woundedTroops`, `wallTraps`, `forgedGear`, `relicShards`, `honorPoints`, and `bossDamageTotal`. Only the verified owner or verified admin can write it; `uid` and `createdAt` are immutable after creation; `starterDiamondsGranted` cannot revert to `false` once `true`; `updatedAt` and `createdAt` must match `request.time`.
3. An `AiAccessRequest` document at `/aiAccessRequests/{userId}` can be created by the verified owner ONLY with `status == 'pending'`, empty `grantToken`, and empty `reviewedByEmail`. Only the verified admin (`infovareports@gmail.com`) can set `status` to `'approved'` or `'rejected'` or write a non-empty `grantToken`.
4. `/admins/{userId}` is read-only to the owner/admin and writable only by the bootstrapped super-admin (`infovareports@gmail.com`).

## 2. Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated `get` on `/users/user_1` -> Denied by default-deny + `isOwner`.
2. Unauthenticated `create` on `/playerProfiles/user_1` -> Denied by `isVerifiedUser()`.
3. Unverified email (`email_verified: false`) attempting `create` on `/users/user_1` even with `email: 'infovareports@gmail.com'` -> Denied by `request.auth.token.email_verified == true`.
4. Regular player creating `/users/uid1` with `role: 'admin'` -> Denied by `incoming().role == 'player'`.
5. Regular player updating `/users/uid1` to change `role` from `'player'` to `'admin'` -> Denied by `affectedKeys().hasOnly(['displayName', 'updatedAt'])`.
6. User `uidA` attempting to `get` `/users/uidB` or `/aiAccessRequests/uidB` (PII leak test) -> Denied by PII isolation (`isOwner || isAdmin`).
7. User `uidA` attempting `list` on `/users` or `/aiAccessRequests` without admin privileges -> Denied.
8. Player creating `/aiAccessRequests/uidA` with `status: 'approved'` or forged `grantToken` -> Denied by `incoming().status == 'pending' && incoming().grantToken == ''`.
9. Player updating `/aiAccessRequests/uidA` to change `status` to `'approved'` -> Denied by `isAdmin()` gate on approval transitions.
10. Shadow field injection (`isSuperUser: true`) on `/playerProfiles/uidA` or `/aiAccessRequests/uidA` -> Denied by `keys().hasOnly(...)` / `affectedKeys().hasOnly(...)`.
11. Poisoned path ID (`userId = 'invalid id with spaces and $'`) -> Denied by `isValidId(userId)`.
12. Client-forged timestamp (`createdAt: timestamp.date(2020, 1, 1)`) -> Denied by `incoming().createdAt == request.time`.
