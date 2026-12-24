# Voter User Manual

How to vote in a CampusVote university election from your browser.

## Before you vote

- You need an approved voter account. Sign in at `/login` with your
  institutional email or your Aadhaar number, plus your password.
  (Registration itself is done on the institution's student roll —
  see an election officer if your account is missing or pending.)
- The election must be **active**. Check the election name and voting
  window shown on the ballot screen.

## Voting process

### Step 1: Open the ballot

Go to `/app/voter` while signed in. The ballot shows the election name
and how many candidates are running.

### Step 2: Confirm and eligibility check

Confirm that you are signed in with your own account. The system then
checks with the election server that your record is eligible and that
you have not already voted **in this election**. If the check says you
have already voted, stop — one ballot per voter per election is
enforced by the server, and there is no override for a normal voter
session.

### Step 3: Choose a candidate

Review the candidate list (name, party/group, manifesto summary) and
select one candidate.

### Step 4: Confirm your vote

Review your selection carefully, then confirm. **This cannot be
undone.** The server re-checks eligibility, election state, and prior
participation inside the transaction that records your ballot — if
the election has closed in the meantime, your vote is rejected rather
than partially recorded.

### Step 5: Save your receipt

You receive a receipt with a 64-character receipt token. It confirms a
ballot was recorded; it does not contain your choice. Keep the token
somewhere safe — it is the only way to check your ballot later, and it
cannot be re-issued.

## Verifying your vote

1. Open `/verify` (the public verification portal).
2. Enter the 64-character receipt token from Step 5.
3. You will see **Ballot recorded** with the ballot ID, election, and
   the date it was recorded. Your choice is never shown — that is
   deliberate. Unknown tokens return "not found".

## FAQ

**Can I vote twice?**
No — one ballot per voter per election, enforced by a database
constraint and re-checked when the ballot is written. You *can* vote
in other elections.

**Is my vote secret?**
Your ballot is stored separately from the record that you voted, with
no shared identifier, and public pages show only totals. Election
officers can see *that* you participated, never *how* you voted. Note
the honest limit: with very small electorates, dates and totals can
narrow statistical possibilities — treat the receipt token like a
password.

**I confirmed the wrong candidate. Can I change it?**
No. Once confirmed, the ballot is final.

**What if the page says my session expired?**
Sessions refresh silently in most cases. If you are returned to the
sign-in page, sign in again and restart from Step 1 — if your ballot
was already recorded, the eligibility check will tell you.

**When are results visible?**
The public results page (`/results`) shows live totals during voting
in this deployment; official publication is the election office's
call at close.

## Your rights

- **Privacy:** your choice is never returned by verification or
  results pages.
- **Verification:** you can confirm your ballot was recorded with the
  receipt token.
- **Assistance:** contact your institution's election office for
  account or eligibility problems — there is no SMS/email voting and
  no biometric step in this system.
