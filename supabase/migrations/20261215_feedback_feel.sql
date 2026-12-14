-- K4: with "not for today's weather" the user says whether they would be cold or too warm, and the temperature of
-- that day is kept with every feedback row. From this the app proposes a change of a personal limit (never by itself).
-- Apply: Supabase dashboard -> SQL Editor (new query, paste everything above the Revert part, Run).
ALTER TABLE outfit_feedback ADD COLUMN IF NOT EXISTS feel text CHECK (feel IN ('cold', 'warm'));
ALTER TABLE outfit_feedback ADD COLUMN IF NOT EXISTS temperature real;

-- Revert:
-- ALTER TABLE outfit_feedback DROP COLUMN feel;
-- ALTER TABLE outfit_feedback DROP COLUMN temperature;
