-- 1. "The colours" can name which colours (hex values, for example {#5a141c,#5a5a3a}); only those are learned. Null = all of them.
-- 2. What the user removed from the list "What the app has learned" in Settings, with the moment of it:
--    {"shade:#5a141c+#5a5a3a": "2026-12-19T12:00:00Z"}. Feedback from before that moment no longer counts for it.
-- Apply: Supabase dashboard -> SQL Editor (new query, paste everything above the Revert part, Run).
ALTER TABLE outfit_feedback ADD COLUMN IF NOT EXISTS colours text[];
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS taste_edits jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Revert:
-- ALTER TABLE outfit_feedback DROP COLUMN colours;
-- ALTER TABLE profiles DROP COLUMN taste_edits;
