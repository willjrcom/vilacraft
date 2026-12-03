CREATE TABLE IF NOT EXISTS players (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 username text NOT NULL UNIQUE,
 password_hash bytea NOT NULL,
 display_name text NOT NULL,
 color integer NOT NULL DEFAULT 4811814 CHECK (color BETWEEN 0 AND 16777215),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash bytea PRIMARY KEY,
 player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_player ON sessions(player_id);
CREATE TABLE IF NOT EXISTS condominiums (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS lots (
 condo_id uuid NOT NULL REFERENCES condominiums(id) ON DELETE CASCADE,
 lot_id text NOT NULL,
 owner_id uuid REFERENCES players(id) ON DELETE SET NULL,
 revision bigint NOT NULL DEFAULT 0,
 objects jsonb NOT NULL DEFAULT '[]',
 original jsonb NOT NULL DEFAULT '[]',
 PRIMARY KEY(condo_id,lot_id),
 UNIQUE(condo_id,owner_id)
);
CREATE TABLE IF NOT EXISTS memberships (
 player_id uuid PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
 condo_id uuid NOT NULL REFERENCES condominiums(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS editors (
 condo_id uuid NOT NULL,
 lot_id text NOT NULL,
 player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
 PRIMARY KEY(condo_id,lot_id,player_id),
 FOREIGN KEY(condo_id,lot_id) REFERENCES lots(condo_id,lot_id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS editor_invites (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 condo_id uuid NOT NULL,
 lot_id text NOT NULL,
 owner_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
 recipient_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(condo_id,lot_id,recipient_id),
 FOREIGN KEY(condo_id,lot_id) REFERENCES lots(condo_id,lot_id) ON DELETE CASCADE,
 CHECK(owner_id <> recipient_id)
);
CREATE INDEX IF NOT EXISTS editor_invites_recipient ON editor_invites(recipient_id);
CREATE TABLE IF NOT EXISTS player_positions (
 player_id uuid PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
 condo_id uuid NOT NULL REFERENCES condominiums(id) ON DELETE CASCADE,
 x double precision NOT NULL,
 y double precision NOT NULL,
 z double precision NOT NULL,
 yaw double precision NOT NULL,
 updated_at timestamptz NOT NULL
);
ALTER TABLE players ADD COLUMN IF NOT EXISTS avatar bytea;
ALTER TABLE players ADD COLUMN IF NOT EXISTS avatar_version bigint NOT NULL DEFAULT 0;

-- Expand existing villas in place; original lot IDs, owners and revisions stay intact.
INSERT INTO lots(condo_id,lot_id)
SELECT c.id, row_name || n::text
FROM condominiums c CROSS JOIN (VALUES ('A'), ('B')) AS rows(row_name)
CROSS JOIN generate_series(1,10) AS n
ON CONFLICT (condo_id,lot_id) DO NOTHING;

-- One original villa globally, selected once. Existing villages keep their data.
ALTER TABLE condominiums ADD COLUMN IF NOT EXISTS is_original boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS condominiums_single_original ON condominiums(is_original) WHERE is_original;
UPDATE condominiums SET is_original=true
WHERE id=(SELECT id FROM condominiums ORDER BY created_at,id LIMIT 1)
AND NOT EXISTS(SELECT 1 FROM condominiums WHERE is_original);

ALTER TABLE lots ADD COLUMN IF NOT EXISTS visit_mode text NOT NULL DEFAULT 'open' CHECK(visit_mode IN ('open','invited'));
CREATE TABLE IF NOT EXISTS visitors (
 condo_id uuid NOT NULL, lot_id text NOT NULL, player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
 PRIMARY KEY(condo_id,lot_id,player_id), FOREIGN KEY(condo_id,lot_id) REFERENCES lots(condo_id,lot_id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS lot_archives (
 condo_id uuid NOT NULL REFERENCES condominiums(id) ON DELETE CASCADE,
 player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
 source_lot text NOT NULL, objects jsonb NOT NULL, PRIMARY KEY(condo_id,player_id)
);
CREATE TABLE IF NOT EXISTS friendships (
 condo_id uuid NOT NULL REFERENCES condominiums(id) ON DELETE CASCADE,
 requester_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
 recipient_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
 accepted boolean NOT NULL DEFAULT false, CHECK(requester_id<>recipient_id),
 PRIMARY KEY(condo_id,requester_id,recipient_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS friendships_pair ON friendships(condo_id,least(requester_id,recipient_id),greatest(requester_id,recipient_id));

-- Existing players retain their appearance; only new accounts need onboarding.
ALTER TABLE players ADD COLUMN IF NOT EXISTS outfit jsonb NOT NULL DEFAULT '{"shirt":"tee","pants":"jeans","hair":"short","hat":"none","glasses":"none","pantsColor":2373190,"hairColor":4206890,"hatColor":4216972}'::jsonb;
ALTER TABLE players ADD COLUMN IF NOT EXISTS character_ready boolean NOT NULL DEFAULT true;
ALTER TABLE players ALTER COLUMN character_ready SET DEFAULT false;

-- One-time layout migration: keep a durable snapshot before moving buildings.
CREATE TABLE IF NOT EXISTS layout_migrations (
 name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS layout_migration_backups (
 migration text NOT NULL, source text NOT NULL, record jsonb NOT NULL
);
DO $layout_migration$
BEGIN
 PERFORM pg_advisory_xact_lock(726455324);
 IF NOT EXISTS (SELECT 1 FROM layout_migrations WHERE name='parallel_streets_v2') THEN
  INSERT INTO layout_migration_backups(migration,source,record)
   SELECT 'parallel_streets_v2','lots',to_jsonb(l) FROM lots l WHERE l.lot_id ~ '^[ANSB](5|6|7|8|9|10)$';
  INSERT INTO layout_migration_backups(migration,source,record)
   SELECT 'parallel_streets_v2','archives',to_jsonb(a) FROM lot_archives a WHERE a.source_lot ~ '^[ANSB](5|6|7|8|9|10)$';
  INSERT INTO layout_migration_backups(migration,source,record)
   SELECT 'parallel_streets_v2','positions',to_jsonb(p) FROM player_positions p WHERE p.x>=32.06;
  UPDATE lots l SET objects=COALESCE((SELECT jsonb_agg(
   CASE WHEN jsonb_typeof(item->'x')='number' THEN jsonb_set(item,'{x}',to_jsonb((item->>'x')::numeric + CASE WHEN substring(l.lot_id from 2)::int>8 THEN 24 ELSE 12 END)) ELSE item END ORDER BY ord)
   FROM jsonb_array_elements(l.objects) WITH ORDINALITY a(item,ord)),'[]'::jsonb), revision=l.revision+1
   WHERE l.lot_id ~ '^[ANSB](5|6|7|8|9|10)$';
  UPDATE lot_archives a SET objects=COALESCE((SELECT jsonb_agg(
   CASE WHEN jsonb_typeof(item->'x')='number' THEN jsonb_set(item,'{x}',to_jsonb((item->>'x')::numeric + CASE WHEN substring(a.source_lot from 2)::int>8 THEN 24 ELSE 12 END)) ELSE item END ORDER BY ord)
   FROM jsonb_array_elements(a.objects) WITH ORDINALITY e(item,ord)),'[]'::jsonb)
   WHERE a.source_lot ~ '^[ANSB](5|6|7|8|9|10)$';
  UPDATE player_positions SET x=x+CASE WHEN x>=112.06 THEN 24 ELSE 12 END WHERE x>=32.06;
  INSERT INTO layout_migrations(name) VALUES('parallel_streets_v2');
 END IF;
END;
$layout_migration$;

-- Per-lot facade settings and archived facade persist independently of objects.
ALTER TABLE lots ADD COLUMN IF NOT EXISTS facade jsonb NOT NULL DEFAULT '{}';
ALTER TABLE lot_archives ADD COLUMN IF NOT EXISTS facade jsonb NOT NULL DEFAULT '{}';

-- Administrator-controlled access to the original house. Preserve the
-- existing visit permissions once; future invited residents require approval.
CREATE TABLE IF NOT EXISTS principal_house_access (
 player_id uuid PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
 granted_at timestamptz NOT NULL DEFAULT now()
);
DO $house_access$
BEGIN
 PERFORM pg_advisory_xact_lock(672220);
 IF NOT EXISTS (SELECT 1 FROM layout_migrations WHERE name='principal_house_access_v1') THEN
  INSERT INTO principal_house_access(player_id)
   SELECT m.player_id FROM memberships m
   JOIN condominiums c ON c.id=m.condo_id AND c.is_original
   JOIN lots l ON l.condo_id=c.id AND l.lot_id='N3'
   WHERE l.owner_id IS NULL OR l.owner_id=m.player_id OR l.visit_mode='open'
    OR EXISTS(SELECT 1 FROM editors e WHERE e.condo_id=c.id AND e.lot_id='N3' AND e.player_id=m.player_id)
    OR EXISTS(SELECT 1 FROM visitors v WHERE v.condo_id=c.id AND v.lot_id='N3' AND v.player_id=m.player_id)
   ON CONFLICT DO NOTHING;
  INSERT INTO layout_migrations(name) VALUES('principal_house_access_v1');
 END IF;
END;
$house_access$;

-- Destructive admin operations keep a durable server-side backup and owner.
CREATE TABLE IF NOT EXISTS admin_construction_backups (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 condo_id uuid NOT NULL,
 player_id uuid NOT NULL,
 source_lot text NOT NULL,
 record jsonb NOT NULL,
 removed_at timestamptz NOT NULL DEFAULT now()
);
