-- Migration 20261224: re-key vote_saga_status from participation to ballot.
--
-- The saga tracked ledger-sync state per participation and the outbox
-- payload carried voter+candidate+participation+ballot identifiers,
-- re-linking voter identity to ballot choice in the retry queue.
-- The saga is now keyed by ballot_id alone (the outbox payload is an
-- unlinkable anchor: ballotId + electionId + receiptHash + castDate),
-- correlated at processing time via outbox_event_id.
--
-- Existing saga rows cannot be mapped participation->ballot (that join
-- is exactly what must not exist), so they are discarded. Saga rows are
-- bookkeeping only; ballots/participations are unaffected.

BEGIN;

DO $$
DECLARE r record;
BEGIN
    FOR r IN
        SELECT schemaname, viewname FROM pg_views
        WHERE schemaname NOT IN ('public', 'pg_catalog', 'information_schema')
    LOOP
        EXECUTE format('DROP VIEW IF EXISTS %I.%I CASCADE', r.schemaname, r.viewname);
    END LOOP;
END $$;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'vote_saga_status'
          AND column_name = 'participation_id'
    ) THEN
        ALTER TABLE vote_saga_status ADD COLUMN ballot_id UUID;
        DELETE FROM vote_saga_status;
        ALTER TABLE vote_saga_status ALTER COLUMN ballot_id SET NOT NULL;
        ALTER TABLE vote_saga_status DROP COLUMN participation_id;
        CREATE UNIQUE INDEX IF NOT EXISTS vote_saga_status_ballot_id_idx
            ON vote_saga_status (ballot_id);
    END IF;
END $$;

COMMIT;
