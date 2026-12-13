-- What the user tells the app about an outfit: "worn" (I wore this today) or "dislike" (I don't like this outfit).
-- The personal taste is learned from these rows. Each user only sees and changes their own rows.
-- Apply: Supabase dashboard -> SQL Editor (new query, paste everything above the Revert part, Run).
CREATE TABLE IF NOT EXISTS outfit_feedback (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  signal text NOT NULL CHECK (signal IN ('worn', 'dislike')),
  look text,
  outfit_key text NOT NULL,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS outfit_feedback_user_idx ON outfit_feedback (user_id);

ALTER TABLE outfit_feedback ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own feedback: read" ON outfit_feedback;
CREATE POLICY "own feedback: read" ON outfit_feedback FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "own feedback: add" ON outfit_feedback;
CREATE POLICY "own feedback: add" ON outfit_feedback FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own feedback: remove" ON outfit_feedback;
CREATE POLICY "own feedback: remove" ON outfit_feedback FOR DELETE USING (auth.uid() = user_id);

-- Revert:
-- DROP TABLE outfit_feedback;
