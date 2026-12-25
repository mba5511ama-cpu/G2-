# B2 Security Specification (Payload-First TDD)

## 1. Data Invariants
1. **Strict Office Isolation**: An office (`offices/{uid}`) can read only its own profile document; only Admins can list or modify other offices.
2. **Permanent Governorate Lock**: Upon creation, `offices/{uid}.governorateLocked` must be `true`. Non-admin updates MUST NOT modify `governorate`, `governorateLocked`, `ownerUid`, `status`, or `createdAt`.
3. **Governorate-Scoped Listings**: Every property created by an office must have `officeId == request.auth.uid`, `ownerUid == request.auth.uid`, and `governorate` strictly equal to the owning office's locked governorate read via `get(/databases/$(database)/documents/offices/$(request.auth.uid)).data.governorate`.
4. **Closed B2B Network Reads**: An authenticated active office may list/get a property ONLY if `ownerUid == request.auth.uid` OR (`visibility == 'network'` AND `status != 'archived'` AND `governorate == office.governorate`). Private listings of another office are denied.
5. **Admin Override Auditability**: Only verified admins (`request.auth.token.email_verified == true` and matching `mba5511ama@gmail.com` or existing in `/admins/{uid}`) may change an office's `governorate`, `status`, or read/write `/auditLogs`.
6. **Immutable Timestamps & Keys**: `createdAt == request.time` on create; `updatedAt == request.time` on update; strict `hasOnly()` key checks prevent ghost/shadow fields.

## 2. The "Dirty Dozen" Rejected Payloads
1. **Self-Assigned Governorate Unlock**: Office sends `{ governorate: "erbil", governorateLocked: false }` on update -> DENIED.
2. **Cross-Governorate Property Injection**: Baghdad office creates property with `{ governorate: "erbil" }` -> DENIED.
3. **Spoofed Owner UID**: Office A creates property with `{ ownerUid: "officeB", officeId: "officeB" }` -> DENIED.
4. **Private Listing Snooping**: Office A attempts `get` on Office B's `{ visibility: "private" }` listing -> DENIED.
5. **Cross-Governorate Network Scraping**: Baghdad office attempts `list` querying `{ governorate: "basra" }` -> DENIED.
6. **Shadow Field Injection**: Office sends `{ ..., isAdmin: true, verified: true }` -> DENIED by `hasOnly()`.
7. **Unverified Email Admin Spoof**: Token with `email: "mba5511ama@gmail.com"` and `email_verified: false` -> DENIED.
8. **ID Poisoning**: Creating `/properties/<1500-char-junk-id>` -> DENIED by `isValidId()`.
9. **Client Timestamp Forgery**: Creating with `createdAt: "2020-01-01T00:00:00Z"` -> DENIED by `== request.time`.
10. **Status Elevation**: Office updates own office `{ status: "active" }` after suspension -> DENIED.
11. **Value Poisoning**: Office updates property `{ priceUsd: -500 }` or `{ title: "<2000 chars>" }` -> DENIED by `isValidProperty()`.
12. **Audit Log Tampering**: Non-admin creates or deletes `/auditLogs/{logId}` -> DENIED.
