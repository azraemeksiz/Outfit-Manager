-- Why the user does not like an outfit (colours / style / weather / piece), and for "piece" which piece.
-- Only that reason is learned. Rows saved before this have no reason and count as before (colours).
-- Apply: Supabase dashboard -> SQL Editor (new query, paste everything above the Revert part, Run).
ALTER TABLE outfit_feedback ADD COLUMN IF NOT EXISTS reason text CHECK (reason IN ('colours', 'style', 'weather', 'piece'));
ALTER TABLE outfit_feedback ADD COLUMN IF NOT EXISTS piece_id bigint;

-- Revert:
-- ALTER TABLE outfit_feedback DROP COLUMN reason;
-- ALTER TABLE outfit_feedback DROP COLUMN piece_id;
