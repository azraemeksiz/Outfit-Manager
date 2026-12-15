-- Row level security of the four original tables, written down as they are on the live database
-- (checked with pg_tables / pg_policies on 2026-12-15). outfit_feedback has its own policies in 20261119_outfit_feedback.sql.
-- Every user reaches only their own rows. Running this again changes nothing: the policies are dropped and created the same.
-- On the live database WITH CHECK is empty, which for a FOR ALL policy means the USING condition is also checked on
-- insert and update; here it is written out explicitly with the same condition.

ALTER TABLE items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can only access their own items" ON items;
CREATE POLICY "Users can only access their own items" ON items
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

ALTER TABLE outfits ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can only access their own outfits" ON outfits;
CREATE POLICY "Users can only access their own outfits" ON outfits
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

ALTER TABLE calendar_entries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can only access their own calendar entries" ON calendar_entries;
CREATE POLICY "Users can only access their own calendar entries" ON calendar_entries
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can only access their own profile" ON profiles;
CREATE POLICY "Users can only access their own profile" ON profiles
  FOR ALL USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
