# API Contract Specification

## Overview

This document defines all API contracts for the Election Management System. All endpoints follow RESTful conventions and return consistent response formats.

For institutional election supervisor and booth workflows (RBAC scopes, eligibility policy operations, ballot token APIs, and custody/audit extensions), refer to:

- `docs/api/INSTITUTIONAL_RBAC_BOOTH_API.md`

---

## Base URL

**Development:** `http://localhost:3000/api/v1`  
**Staging:** `https://staging-api.election-system.com/api/v1`  
**Production:** `https://<your-render-service>.onrender.com/api/v1`

---

## Standard Response Format

### Success Response
```json
{
  "success": true,
  "data": {},
  "message": "Operation completed successfully",
  "timestamp": "2024-02-09T01:30:00Z"
}
```

### Error Response
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable error message",
    "details": {}
  },
  "timestamp": "2024-02-09T01:30:00Z"
}
```

---

## Authentication Endpoints

### 1. Register Voter
**POST** `/api/v1/auth/signup-voter` (institutional signup, pending admin approval; legacy `/api/v1/auth/register-voter` is RETIRED and returns 410 `REGISTRATION_RETIRED` — it creates nothing)

**Request:**
```json
{
  "rollNumber": "STU0001",
  "email": "john@example.com",
  "password": "secret-password",
  "fullName": "John Doe",
  "aadharNumber": "123456789012",
  "districtId": "uuid"
}
```

**Response (201):**
```json
{
  "success": true,
  "data": {
    "voterId": "uuid",
    "status": "pending",
    "registrationDate": "2024-02-09T01:30:00Z"
  },
  "message": "Registration successful. Awaiting admin approval."
}
```

**Errors:**
- 400: Invalid Aadhar or already registered
- 422: Age < 18
- 500: Server error

---

### 2. Refresh Session
**POST** `/api/v1/auth/refresh`  
**Auth:** HttpOnly `refresh_token` cookie (scoped to /api/v1/auth), no access token required

Rotates the refresh token (single-use) and issues a fresh 15-minute
access-token cookie. Reusing an already-rotated token revokes the
whole session family.

**Response (200):**
```json
{
  "success": true,
  "csrfToken": "<hmac-bound-csrf-token>"
}
```
(No JWT in JSON. Set-Cookie: `auth_token` HttpOnly + replacement
`refresh_token` HttpOnly. Non-browser clients use
`POST /api/v1/auth/token-exchange` for a Bearer token instead.)

**Errors:**
- 401: `REFRESH_INVALID` / `REFRESH_EXPIRED` / `REFRESH_REUSE_DETECTED`
- 429: Rate limited

(biometric login was removed: it verified a client-supplied hash
against predictable seeded values and authenticated no one)

---

### 3. Admin Login
**POST** `/api/v1/auth/admin/login`

**Request:**
```json
{
  "username": "admin",
  "password": "secure_password"
}
```

**Response (200):**
```json
{
  "success": true,
  "data": {
    "role": "ADMIN",
    "permissions": ["CREATE_ELECTION", "MANAGE_CANDIDATES"]
  }
}
```

---

## Voting Endpoints

### 4. Cast Vote
**POST** `/api/v1/votes/cast`  
**Auth:** Required — voter-role JWT (access cookie or Bearer). Identity is taken from the token; a body `voterId` that disagrees is rejected (403)

**Request:**
```json
{
  "electionId": "uuid",
  "candidateId": "uuid",
  "districtId": "uuid",
  "terminalId": "TERM-001",
  "nonce": "optional-client-nonce"
}
```

**Response (201):**
```json
{
  "success": true,
  "data": {
    "voteId": "ballot_uuid",
    "receipt": {
      "receiptId": "64-char receipt token (shown once)",
      "voteId": "ballot_uuid",
      "electionId": "uuid",
      "timestamp": 1739000000000,
      "qrCode": "RECEIPT|..."
    }
  },
  "message": "Vote cast successfully"
}
```

**Errors:**
- 400: Validation failed (missing/invalid fields)
- 401: Unauthenticated
- 403: Body voterId does not match the token (or non-voter role)
- 409: Already voted in this election
- 500: Cast failed (including election not active / window closed)

---

### 5. Verify Vote
**GET** `/api/v1/votes/verify/:receiptId` (64-char receipt token from casting)

**Response (200):**
```json
{
  "success": true,
  "verified": true,
  "vote": {
    "ballotId": "uuid",
    "electionId": "uuid",
    "castDate": "2026-12-15"
  }
}
```

Unknown receipt → 404 `{verified: false}`. The response never
contains the voter, the chosen candidate, or a terminal.

---

### 6. Get Results
**GET** `/api/v1/results/:electionId` (legacy alias: `/api/v1/votes/results/:electionId`)  
**Query Params:** `?district=uuid&type=PRELIMINARY`

**Response (200):**
```json
{
  "success": true,
  "data": {
    "electionId": "uuid",
    "electionName": "General Election 2024",
    "status": "COMPLETED",
    "totalVotes": 10000,
    "results": [
      {
        "candidateId": "uuid",
        "candidateName": "Candidate A",
        "partyName": "Party X",
        "voteCount": 4500,
        "percentage": 45.0,
        "rank": 1
      }
    ],
    "generatedAt": "2024-02-09T01:30:00Z"
  }
}
```

---

## Election Management Endpoints

### 7. Create Election
**POST** `/elections`  
**Auth:** Admin only

**Request:**
```json
{
  "electionName": "General Election 2024",
  "electionType": "GENERAL",
  "description": "National general election",
  "startDate": "2024-03-15T06:00:00Z",
  "endDate": "2024-03-15T18:00:00Z",
  "region": "National"
}
```

**Response (201):**
```json
{
  "success": true,
  "data": {
    "electionId": "uuid",
    "status": "SCHEDULED"
  }
}
```

---

### 8. List Elections
**GET** `/elections`  
**Query:** `?status=ONGOING&region=National`

**Response (200):**
```json
{
  "success": true,
  "data": {
    "elections": [
      {
        "electionId": "uuid",
        "electionName": "General Election 2024",
        "status": "ONGOING",
        "startDate": "2024-03-15T06:00:00Z",
        "totalVotes": 5000
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 1
    }
  }
}
```

---

## Candidate Endpoints

### 9. Add Candidate
**POST** `/candidates`  
**Auth:** Admin only

**Request:**
```json
{
  "electionId": "uuid",
  "candidateName": "John Smith",
  "partyName": "Democratic Party",
  "partySymbol": "🦅",
  "age": 45,
  "manifesto": "Policy platform...",
  "photoUrl": "https://cdn.example.com/photo.jpg"
}
```

**Response (201):**
```json
{
  "success": true,
  "data": {
    "candidateId": "uuid",
    "status": "ACTIVE"
  }
}
```

---

### 10. List Candidates
**GET** `/candidates/:electionId`

**Response (200):**
```json
{
  "success": true,
  "data": {
    "candidates": [
      {
        "candidateId": "uuid",
        "candidateName": "John Smith",
        "partyName": "Democratic Party",
        "partySymbol": "🦅",
        "photoUrl": "url"
      }
    ]
  }
}
```

---

## Audit Endpoints

### 11. Get Audit Logs
**GET** `/audit`  
**Auth:** Observer/Admin only  
**Query:** `?eventType=VOTE_CAST&startDate=2024-01-01&limit=100`

**Response (200):**
```json
{
  "success": true,
  "data": {
    "logs": [
      {
        "logId": "uuid",
        "eventType": "VOTE_CAST",
        "userId": "uuid",
        "timestamp": "2024-02-09T01:30:00Z",
        "success": true,
        "metadata": {}
      }
    ],
    "pagination": {
      "total": 1000,
      "page": 1,
      "limit": 100
    }
  }
}
```

---

## Complete Endpoint List

| Method | Endpoint | Auth | Role | Description |
|--------|----------|------|------|-------------|
| POST | /api/v1/auth/signup-voter | No | Public | Register voter |
| POST | /api/v1/auth/login-email | No | Public | Voter login (email) |
| POST | /api/v1/auth/login-aadhaar | No | Public | Voter login (Aadhaar + password) |
| POST | /api/v1/auth/refresh | Refresh cookie | Voter/Admin | Rotate session |
| POST | /api/v1/auth/admin/login | No | Public | Admin login |
| POST | /api/v1/votes/cast | Yes | Voter | Cast vote |
| GET | /api/v1/votes/verify/:receiptId | No | Public | Verify receipt |
| GET | /api/v1/results/:electionId | No | Public | Get results |
| POST | /elections | Yes | Admin | Create election |
| GET | /elections | Yes | All | List elections |
| PUT | /elections/:id | Yes | Admin | Update election |
| POST | /candidates | Yes | Admin | Add candidate |
| GET | /candidates/:electionId | No | Public | List candidates |
| GET | /audit | Yes | Observer | Audit logs |

---

## Request Headers

**All Requests:**
```
Content-Type: application/json
Accept: application/json
```

**Authenticated Requests:**
```
Authorization: Bearer <jwt_token>
```

**IoT Terminal Requests:**
```
X-Terminal-MAC: 00:1B:44:11:3A:B7
X-Terminal-ID: TERM-001
```

---

## Status Codes

| Code | Meaning |
|------|---------|
| 200 | Success |
| 201 | Created |
| 400 | Bad Request |
| 401 | Unauthorized |
| 403 | Forbidden |
| 404 | Not Found |
| 422 | Validation Error |
| 429 | Rate Limit Exceeded |
| 500 | Server Error |
| 503 | Service Unavailable |

---

## Rate Limiting

**Default:** 100 requests / 15 minutes per IP  
**Voting:** 10 requests / hour per voter  
**Admin:** 1000 requests / hour

**Headers:**
```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1234567890
```

---

**See:** [`openapi.yaml`](../api/openapi.yaml) for complete OpenAPI 3.0 specification

**Document Version:** 1.0  
**Last Updated:** February 2024
