# Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. A `UserAccount` document at `/users/{userId}` can only be read or created by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) or the verified bootstrapped admin (`infovareports@gmail.com`). Users can never elevate `role` to `'admin'` on create or update.
2. A `PlayerProfile` document at `/playerProfiles/{userId}` stores persistent game progression without PII (no email). Only the verified owner or verified admin can write it; `uid` and `createdAt` are immutable after creation; `updatedAt` and `createdAt` must match `request.time`.
3. `/admins/{userId}` is read-only to the owner/admin and writable only by the bootstrapped super-admin (`infovareports@gmail.com`).

## 2. Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated `get` on `/users/user_1` -> Denied by default-deny + `isVerifiedOwner`.
2. Unauthenticated `create` on `/playerProfiles/user_1` -> Denied by `isVerifiedUser()`.
3. Unverified email (`email_verified: false`) attempting `create` on `/users/user_1` even with `email: 'infovareports@gmail.com'` -> Denied by `request.auth.token.email_verified == true`.
4. Regular player creating `/users/uid1` with `role: 'admin'` -> Denied by `incoming().role == 'player'`.
5. Regular player updating `/users/uid1` to change `role` from `'player'` to `'admin'` -> Denied by `affectedKeys().hasOnly(['displayName', 'updatedAt'])`.
6. User `uidA` attempting to `get` `/users/uidB` (PII leak test) -> Denied by PII isolation (`isOwner || isAdmin`).
7. User `uidA` attempting `list` on `/users` without admin privileges -> Denied.
8. Shadow field injection (`isSuperUser: true`) on `/playerProfiles/uidA` -> Denied by `keys().hasOnly(...)` / `affectedKeys().hasOnly(...)`.
9. Poisoned path ID (`userId = 'invalid id with spaces and $'`) -> Denied by `isValidId(userId)`.
10. Unbounded array injection (`unlockedHeroes` of 50 strings) on `/playerProfiles/uidA` -> Denied by `unlockedHeroes.size() <= 9`.
11. Client-forged timestamp (`createdAt: timestamp.date(2020, 1, 1)`) -> Denied by `incoming().createdAt == request.time`.
12. Ownership hijack on `/playerProfiles/uidA` changing `uid` to `'uidB'` -> Denied by `incoming().uid == existing().uid`.
