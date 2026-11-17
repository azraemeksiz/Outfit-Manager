-- Garment type (e.g. sneakers, heels, shirt) suggested from the photo and confirmed by the user.
-- NULL = not set (old pieces stay as they are). No CHECK on purpose: the list of types may grow.
-- Apply: Supabase dashboard -> SQL Editor (new query, paste only this).
ALTER TABLE items ADD COLUMN IF NOT EXISTS type text DEFAULT NULL;

-- Revert:
-- ALTER TABLE items DROP COLUMN type;
