-- The voter_passkeys model was never wired to any route (no WebAuthn
-- ceremony exists); drop the orphaned table.
DROP TABLE IF EXISTS voter_passkeys;
