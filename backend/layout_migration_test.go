package main

import (
 "context"
 "encoding/json"
 "fmt"
 "os"
 "testing"
 "time"

 "github.com/jackc/pgx/v5/pgxpool"
)

// Exercise the actual PostgreSQL migration twice with existing lot, archive,
// position and history revisions; the second boot must not move anything again.
func TestStreetLayoutMigration(t *testing.T) {
 dsn := os.Getenv("TEST_DATABASE_URL")
 if dsn == "" { t.Skip("requires dedicated TEST_DATABASE_URL") }
 ctx := context.Background()
 admin, err := pgxpool.New(ctx, dsn); if err != nil { t.Fatal(err) }; defer admin.Close()
 schema := fmt.Sprintf("vila_layout_%d", time.Now().UnixNano())
 if _,err=admin.Exec(ctx,"CREATE SCHEMA "+schema);err!=nil {t.Fatal(err)}
 defer admin.Exec(ctx,"DROP SCHEMA "+schema+" CASCADE")
 cfg,err:=pgxpool.ParseConfig(dsn);if err!=nil {t.Fatal(err)}
 cfg.ConnConfig.RuntimeParams["search_path"]=schema
 db,err:=pgxpool.NewWithConfig(ctx,cfg);if err!=nil {t.Fatal(err)};defer db.Close()
 script,err:=migrations.ReadFile("schema.sql");if err!=nil {t.Fatal(err)}
 if _,err=db.Exec(ctx,string(script));err!=nil {t.Fatal(err)}
 var condo, playerID string
 if err=db.QueryRow(ctx,`INSERT INTO condominiums(name) VALUES('teste') RETURNING id::text`).Scan(&condo);err!=nil {t.Fatal(err)}
 if err=db.QueryRow(ctx,`INSERT INTO players(username,password_hash,display_name) VALUES('migracao',decode('00','hex'),'Teste') RETURNING id::text`).Scan(&playerID);err!=nil {t.Fatal(err)}
 if _,err=db.Exec(ctx,`INSERT INTO lots(condo_id,lot_id,owner_id,revision,objects) VALUES($1,'N5',$2,7,'[{"id":"chair","x":42,"z":0}]'::jsonb),($1,'N9',NULL,2,'[{"id":"wall","x":120,"z":0}]'::jsonb)`,condo,playerID);err!=nil {t.Fatal(err)}
 if _,err=db.Exec(ctx,`INSERT INTO lot_archives(condo_id,player_id,source_lot,objects) VALUES($1,$2,'S9','[{"id":"desk","x":120}]')`,condo,playerID);err!=nil {t.Fatal(err)}
 if _,err=db.Exec(ctx,`INSERT INTO player_positions(player_id,condo_id,x,y,z,yaw,updated_at) VALUES($1,$2,42,0,0,0,now())`,playerID,condo);err!=nil {t.Fatal(err)}
 if _,err=db.Exec(ctx,`DELETE FROM layout_migrations WHERE name='parallel_streets_v2'`);err!=nil {t.Fatal(err)}
 for i:=0;i<2;i++ {if _,err=db.Exec(ctx,string(script));err!=nil {t.Fatal(err)}}
 for _,want:=range []struct{id string;x float64;rev int64}{{"N5",54,8},{"N9",144,3}} {
  var raw []byte;var rev int64
  if err=db.QueryRow(ctx,`SELECT objects,revision FROM lots WHERE condo_id=$1 AND lot_id=$2`,condo,want.id).Scan(&raw,&rev);err!=nil {t.Fatal(err)}
  var objects []struct{X float64 `json:"x"`};if err=json.Unmarshal(raw,&objects);err!=nil {t.Fatal(err)}
  if len(objects)!=1||objects[0].X!=want.x||rev!=want.rev {t.Fatalf("%s: %s revision %d",want.id,raw,rev)}
 }
 var archived, position float64;var backups int
 if err=db.QueryRow(ctx,`SELECT (objects->0->>'x')::float8 FROM lot_archives WHERE player_id=$1`,playerID).Scan(&archived);err!=nil {t.Fatal(err)}
 if err=db.QueryRow(ctx,`SELECT x FROM player_positions WHERE player_id=$1`,playerID).Scan(&position);err!=nil {t.Fatal(err)}
 if err=db.QueryRow(ctx,`SELECT count(*) FROM layout_migration_backups WHERE migration='parallel_streets_v2'`).Scan(&backups);err!=nil {t.Fatal(err)}
 if archived!=144||position!=54||backups<4 {t.Fatalf("archive=%v position=%v backups=%v",archived,position,backups)}
}
