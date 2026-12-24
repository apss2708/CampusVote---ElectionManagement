# Canonical Data Model Specification

## Data Glossary

This document defines the canonical data model for the Election Management System. All services must use these exact field names and types.

---

## 1. Elections

### Entity: Election
**Description:** Represents an electoral event

**Schema:**
```json
{
  "election_id": "uuid",
  "election_name": "string",
  "election_type": "enum[GENERAL, LOCAL, REFERENDUM, BY_ELECTION]",
  "description": "string",
  "start_date": "timestamp",
  "end_date": "timestamp",
  "status": "enum[SCHEDULED, ONGOING, COMPLETED, CANCELLED]",
  "region": "string",
  "total_registered_voters": "integer",
  "total_votes_cast": "integer",
  "created_at": "timestamp",
  "updated_at": "timestamp",
  "created_by": "uuid"
}
```

**Database:** PostgreSQL `elections` table  
**Ledger:** ballot anchors only, when FABRIC_ENABLED  
**API:** `/api/v1/elections`

**Constraints:**
- `election_id`: Primary key, UUID v4
- `election_name`: Unique, max 200 chars
- `start_date` < `end_date`
- `status`: Auto-updates based on dates

---

## 2. Candidates

### Entity: Candidate
**Description:** Individuals running for election

**Schema:**
```json
{
  "candidate_id": "uuid",
  "election_id": "uuid",
  "candidate_name": "string",
  "party_name": "string",
  "party_symbol": "string",
  "age": "integer",
  "manifesto": "text",
  "photo_url": "string",
  "status": "enum[ACTIVE, WITHDRAWN, DISQUALIFIED]",
  "created_at": "timestamp",
  "updated_at": "timestamp"
}
```

**Database:** PostgreSQL `candidates` table  
**Ledger:** ballot anchors only, when FABRIC_ENABLED  
**API:** `/api/v1/candidates`

**Constraints:**
- `candidate_id`: Primary key, UUID v4
- `election_id`: Foreign key → elections.election_id
- `age`: Must be ≥ 25 (for general elections)
- Unique (`election_id`, `candidate_name`)

---

## 3. Precincts / Districts

### Entity: District
**Description:** Geographic voting area

**Schema:**
```json
{
  "district_id": "uuid",
  "district_name": "string",
  "district_code": "string",
  "region": "string",
  "state": "string",
  "population": "integer",
  "registered_voters": "integer",
  "polling_stations": "integer",
  "coordinates": {
    "latitude": "float",
    "longitude": "float"
  },
  "created_at": "timestamp",
  "updated_at": "timestamp"
}
```

**Database:** PostgreSQL `districts` table  
**Ledger:** ballot anchors only, when FABRIC_ENABLED  
**API:** `/api/v1/districts`

**Constraints:**
- `district_id`: Primary key, UUID v4
- `district_code`: Unique, 10 chars
- `registered_voters` ≤ `population`

---

## 4. Voters

### Entity: Voter
**Description:** Registered voter account. There is no biometric data
anywhere in the schema (the former hash-only gate was removed).

**Schema (PostgreSQL `voters`):**
- `voter_id` UUID PK
- `roll_number`, `email` (unique), `full_name`
- `password` bcrypt hash (cost 12), nullable for roll-imported accounts
- `aadhar_hash` VARCHAR(64) unique — keyed HMAC-SHA256 of the Aadhaar
  number (see `backend/src/utils/aadhaar.js`); the plaintext number is
  never stored
- `district_id` FK → districts, `admin_id` FK → admin_users (scope)
- `status` (pending/active/...), `is_approved`, `is_active`
- `has_voted` BOOLEAN — legacy voter-wide display flag only; duplicate
  detection is per-election via participations, never this flag
- `registration_date`, `created_at`, `updated_at`

**API:** `/api/v1/auth/*` (signup/login), `/api/v1/voters` (admin)

---

## 5. Participation & Ballots (split by design)

Participation and ballots are separate tables with **no shared
identifier**, written atomically in one transaction. Nothing in the
schema joins who voted to how they voted.

### Entity: Participation (`participations`)
- `participation_id` UUID PK
- `voter_id` FK → voters, `election_id` FK → elections
- `participated_at` timestamp
- UNIQUE(`voter_id`, `election_id`) — the double-vote guard

### Entity: Ballot (`ballots`)
- `ballot_id` UUID PK (also returned to the voter as `voteId`)
- `election_id` FK, `candidate_id` FK (nullable), `ranking_payload` JSONB nullable
- `receipt_hash` VARCHAR(64) UNIQUE — SHA-256 of the voter-held
  256-bit receipt token (the token itself is never stored)
- `cast_date` DATE — day granularity only; no voter, terminal, nonce,
  or precise timestamp exists on this table

### Session tables
- `revoked_tokens` — SHA-256(token) PK + expiry; persistent logout revocation
- `refresh_tokens` — SHA-256(token) PK, family id, subject
  (voter/admin), expiry, revocation/replacement chain for rotation
  and reuse detection

**Optional ledger anchor:** when `FABRIC_ENABLED=true`, the ballot
anchor `{ballotId, electionId, receiptHash, castDate}` may be recorded
on Hyperledger Fabric (and retried via the outbox with the same
anchor-only payload). The database ballots table remains the tally
source of truth.

**Constraints:**
- One participation per (voter_id, election_id) — unique index, also
  re-checked inside the casting transaction under voter lock
- Election state/window re-checked on the locked election row inside
  the same transaction

---

## 7. Results

### Entity: ElectionResult
**Description:** Aggregated election outcomes

**Schema:**
```json
{
  "result_id": "uuid",
  "election_id": "uuid",
  "candidate_id": "uuid",
  "district_id": "uuid",
  "vote_count": "integer",
  "percentage": "float",
  "rank": "integer",
  "result_type": "enum[PRELIMINARY, FINAL, RECOUNT]",
  "calculated_at": "timestamp",
  "verified": "boolean",
  "receipt_hash": "string"
}
```

**Database:** PostgreSQL `election_results` table  
**Ledger (optional):** tally is computed from `ballots`; no hash needs ledger storage  
**API:** `/api/v1/results`

**Constraints:**
- Composite key: (election_id, candidate_id, district_id, result_type)
- Sum of all vote_counts must equal total votes in election
- Percentages must sum to 100%

---

## 8. Audit Logs

### Entity: AuditLog
**Description:** Comprehensive activity log

**Schema:**
```json
{
  "_id": "objectId",
  "log_id": "uuid",
  "event_type": "enum[VOTE_CAST, VOTER_REGISTERED, LOGIN, ...]",
  "user_id": "string",
  "user_role": "enum[VOTER, ADMIN, OBSERVER, AUDITOR]",
  "timestamp": "timestamp",
  "ip_address": "string",
  "terminal_id": "string",
  "success": "boolean",
  "error_message": "string",
  "metadata": "object",
  "election_id": "string",
  "session_id": "string"
}
```

**Database:** MongoDB `audit_logs` collection  
**Ledger:** not stored (audit stays in MongoDB)  
**API:** `/api/v1/audit`

**Indexes:**
- `event_type` + `timestamp`
- `user_id` + `timestamp`
- `terminal_id` + `timestamp`

---

## Field Name Standards

### Naming Conventions

**IDs:**
- Always use `<entity>_id` format
- Type: UUID v4 (string representation)
- Example: `voter_id`, `election_id`, `candidate_id`

**Timestamps:**
- Use `_at` suffix
- Format: ISO 8601 (`2024-02-09T01:30:00Z`)
- Fields: `created_at`, `updated_at`, `deleted_at`, `verified_at`

**Enums:**
- UPPERCASE_SNAKE_CASE
- Example: `ONGOING`, `ACTIVE`, `COMPLETED`

**Booleans:**
- Positive phrasing: `is_active`, `has_voted`, `authorized`
- Never: `not_active`, `disabled`

**Hashes:**
- Use `_hash` suffix
- Example: `aadhar_hash`, `receipt_hash`, `token_hash`
- Algorithm: SHA-256 (64-char hex)

**Encrypted Data:**
- Use `encrypted_` prefix
- Include: `encrypted`, `iv`, `salt`, `tag` fields
- Algorithm: AES-256-GCM

---

## Data Type Mappings

### PostgreSQL → JSON API

| Concept | PostgreSQL | JSON API | Ledger anchor (optional) |
|---------|-----------|----------|---------------------|
| ID | UUID | string | string |
| Name | VARCHAR(200) | string | string |
| Description | TEXT | string | string |
| Timestamp | TIMESTAMPTZ | string (ISO 8601) | int64 (epoch ms) |
| Enum | VARCHAR(50) | string | string |
| Boolean | BOOLEAN | boolean | bool |
| Integer | INTEGER | number | int32 |
| Float | NUMERIC | number | float64 |
| JSON | JSONB | object | string (serialized) |

---

## Cross-Service Data Consistency

### Shared Enums

**Election Status:**
```
SCHEDULED | ONGOING | COMPLETED | CANCELLED
```

**Voter Status:**
```
ACTIVE | BLOCKED | PENDING
```

**Terminal Status:**
```
ACTIVE | INACTIVE | MAINTENANCE | COMPROMISED
```

**Result Type:**
```
PRELIMINARY | FINAL | RECOUNT
```

**Event Type (Audit):**
```
VOTE_CAST | VOTER_REGISTERED | VOTER_AUTHENTICATED |
ELECTION_CREATED | CANDIDATE_ADDED | TERMINAL_AUTHORIZED |
FRAUD_DETECTED | ADMIN_LOGIN | OBSERVER_ACCESS |
LEDGER_ANCHOR_RECORDED | LEDGER_ANCHOR_DEFERRED | RECOUNT_INITIATED
```

---

## Validation Rules

### Universal Rules

1. **UUIDs:** Always v4, lowercase with hyphens
2. **Timestamps:** Always UTC, ISO 8601
3. **Emails:** RFC 5322 compliant
4. **Phone:** E.164 format (+CCNNNNNNNNN)
5. **Names:** 2-100 characters, Unicode allowed
6. **IDs:** Never null, never reused

### Entity-Specific Rules

**Voter:**
- Aadhaar (when provided): exactly 12 digits, stored only as keyed HMAC (`aadhar_hash`)
- No biometric enrolment exists

**Vote:**
- Must be during the election window, re-checked under lock in-transaction
- One participation per voter per election (unique constraint)
- Ballot rows carry no voter/terminal/timestamp-precision identifiers

**Terminal:**
- Removed with the IoT prototype; no terminal rules apply

---

## Data Relationships

```mermaid
erDiagram
    ELECTION ||--o{ CANDIDATE : has
    ELECTION ||--o{ VOTE : contains
    ELECTION ||--o{ RESULT : produces
    
    DISTRICT ||--o{ VOTER : registered_in
    DISTRICT ||--o{ TERMINAL : located_in
    DISTRICT ||--o{ RESULT : aggregated_by
    
    VOTER ||--o| VOTE : casts
    CANDIDATE ||--o{ VOTE : receives
    TERMINAL ||--o{ VOTE : records
    
    VOTE ||--|| AUDIT_LOG : generates
```

---

## API-Database-Ledger Mapping

| Entity | PostgreSQL | MongoDB | Ledger anchor (optional) | API Endpoint |
|--------|-----------|---------|--------------------------|--------------|
| Election | ✅ Full | ❌ | Anchor only | /elections |
| Candidate | ✅ Full | ❌ | ❌ | /candidates |
| District | ✅ Full | ❌ | ❌ | /districts |
| Voter | ✅ Full (HMAC identifiers) | ❌ | ❌ | /voters |
| Participation | ✅ Full | ❌ | ❌ | /votes/status |
| Ballot | ✅ Full | ❌ | ⚠️ Anchor (ballotId+election+receiptHash+date) | /votes |
| Result | ✅ Full (derived) | ❌ | ❌ | /results |
| AuditLog | ❌ | ✅ Full | ❌ | /audit |

**Legend:**
- ✅ Full: Complete record stored
- ⚠️ Metadata: Partial data (no vote content)
- ❌: Not stored

---

## Validation Checklist

- [x] All entities have unique ID fields
- [x] Field naming is consistent across services
- [x] No conflicting field names
- [x] Enum values standardized
- [x] Data types mapped across platforms
- [x] Relationships clearly defined
- [x] Security considerations documented
- [x] API-DB-ledger mapping complete

---

**Document Version:** 1.0  
**Last Updated:** February 2024  
**Status:** ✅ Complete
