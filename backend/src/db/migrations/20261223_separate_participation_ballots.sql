-- Migration 20261223: separate participation from ballots.
--
-- Before: one voting_records row linked voter_id + candidate_id +
-- terminal_id + precise timestamp + nonce in a single record, so
-- anyone with database or audit-log access could join "who voted"
-- to "how they voted".
--
-- After:
--   participations (voter_id, election_id, participated_at)  -- who/when
--   ballots        (ballot_id, election_id, candidate_id,
--                   ranking_payload, receipt_hash, cast_date) -- choice
-- No shared identifier exists between the two tables. Receipt
-- verification hashes the presented token and matches ballots only.
--
-- Existing receipt hashes (verification_hash) are carried over as
-- receipt_hash, so receipts issued before this migration keep working.
--
-- ROLLBACK: by design there is no reliable down-migration (the join
-- information is destroyed). Restore from a pre-migration pg_dump.
-- Take one before applying:
--   pg_dump "$DATABASE_URL" -Fc -f pre-20261223.dump

BEGIN;

-- 1. New tables (IF NOT EXISTS keeps this safe on databases where
--    sequelize.sync() already created them from the new models).
CREATE TABLE IF NOT EXISTS participations (
    participation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    voter_id UUID NOT NULL REFERENCES voters(voter_id),
    election_id UUID NOT NULL REFERENCES elections(election_id),
    participated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS participations_voter_election_unique_idx
    ON participations (voter_id, election_id);
CREATE INDEX IF NOT EXISTS participations_election_idx
    ON participations (election_id);

CREATE TABLE IF NOT EXISTS ballots (
    ballot_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    election_id UUID NOT NULL REFERENCES elections(election_id),
    candidate_id UUID REFERENCES candidates(candidate_id),
    ranking_payload JSONB,
    receipt_hash VARCHAR(64) NOT NULL,
    cast_date DATE NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ballots_receipt_hash_idx
    ON ballots (receipt_hash);
CREATE INDEX IF NOT EXISTS ballots_election_candidate_idx
    ON ballots (election_id, candidate_id);

-- 2. Backfill from voting_records (when present).
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'voting_records'
    ) THEN
        INSERT INTO participations (participation_id, voter_id, election_id, participated_at)
        SELECT gen_random_uuid(), voter_id, election_id,
               COALESCE(vote_timestamp, created_at, now())
        FROM voting_records
        ON CONFLICT (voter_id, election_id) DO NOTHING;

        INSERT INTO ballots (ballot_id, election_id, candidate_id, ranking_payload, receipt_hash, cast_date)
        SELECT record_id, election_id, candidate_id, ranking_payload,
               verification_hash,
               COALESCE(vote_timestamp, created_at, now())::date
        FROM voting_records
        WHERE verification_hash IS NOT NULL
        ON CONFLICT (receipt_hash) DO NOTHING;
    END IF;
END $$;

-- 3. Re-key vote_saga_status from ballot to participation.
--    Bounded-context views (vote.vote_saga_status etc.) depend on the old
--    columns; drop and let the app recreate them on boot
--    (ensureBoundedContextViews runs SELECT * views per context schema).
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
          AND column_name = 'vote_id'
    ) THEN
        ALTER TABLE vote_saga_status
            ADD COLUMN IF NOT EXISTS participation_id UUID;

        UPDATE vote_saga_status s
        SET participation_id = p.participation_id
        FROM participations p
        WHERE p.voter_id = s.voter_id AND p.election_id = s.election_id;

        -- Saga rows whose participation no longer exists cannot be keyed;
        -- they tracked only the (now disabled-by-default) ledger sync.
        DELETE FROM vote_saga_status WHERE participation_id IS NULL;

        ALTER TABLE vote_saga_status ALTER COLUMN participation_id SET NOT NULL;
        ALTER TABLE vote_saga_status DROP COLUMN vote_id;
        ALTER TABLE vote_saga_status DROP COLUMN voter_id;
        -- Legacy rows may contain several saga records per participation
        -- (one per past failed attempt); keep the newest per participation.
        DELETE FROM vote_saga_status a
        USING vote_saga_status b
        WHERE a.participation_id = b.participation_id AND a.ctid < b.ctid;
        CREATE UNIQUE INDEX IF NOT EXISTS vote_saga_status_participation_id_idx
            ON vote_saga_status (participation_id);
    END IF;
END $$;

-- 4. Drop the linkable table and the retired biometric column.
DROP TABLE IF EXISTS voting_records;
ALTER TABLE voters DROP COLUMN IF EXISTS biometric_hash;

COMMIT;
