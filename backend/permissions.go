package main

import (
	"context"
	"errors"
	"net/http"
	"strings"

	"github.com/jackc/pgx/v5"
)

type permissionEntry struct {
	ID       string `json:"id"`
	Lot      string `json:"lot"`
	Username string `json:"username"`
	Kind     string `json:"kind"`
}

// Only the owner and recipient can see an invitation or granted permission.
func (a *app) permissions(ctx context.Context, p player) ([]permissionEntry, error) {
	rows, err := a.db.Query(ctx, `
 SELECT i.id::text,i.lot_id,u.username,CASE WHEN i.owner_id=$2 THEN 'sent' ELSE 'received' END
 FROM editor_invites i JOIN lots l ON l.condo_id=i.condo_id AND l.lot_id=i.lot_id AND l.owner_id=i.owner_id
 JOIN players u ON u.id=CASE WHEN i.owner_id=$2 THEN i.recipient_id ELSE i.owner_id END
 WHERE i.condo_id=$1 AND (i.owner_id=$2 OR i.recipient_id=$2)
 UNION ALL
 SELECT e.player_id::text,e.lot_id,u.username,'granted'
 FROM editors e JOIN lots l ON l.condo_id=e.condo_id AND l.lot_id=e.lot_id
 JOIN players u ON u.id=e.player_id WHERE e.condo_id=$1 AND l.owner_id=$2
 UNION ALL
 SELECT l.owner_id::text,e.lot_id,u.username,'access'
 FROM editors e JOIN lots l ON l.condo_id=e.condo_id AND l.lot_id=e.lot_id
 JOIN players u ON u.id=l.owner_id WHERE e.condo_id=$1 AND e.player_id=$2
 ORDER BY 4,3`, p.Condo, p.ID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := []permissionEntry{}
	for rows.Next() {
		var e permissionEntry
		if err = rows.Scan(&e.ID, &e.Lot, &e.Username, &e.Kind); err != nil {
			return nil, err
		}
		result = append(result, e)
	}
	return result, rows.Err()
}

func (a *app) grant(w http.ResponseWriter, r *http.Request, p player) {
	var in struct {
		Username string
		Allow    bool
	}
	if !read(w, r, &in) {
		return
	}
	ctx := r.Context()
	tx, err := a.db.Begin(ctx)
	if err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	defer tx.Rollback(ctx)
	// Serialize permission writes, including acceptance versus revocation.
	if _, err = tx.Exec(ctx, `SELECT pg_advisory_xact_lock(672220)`); err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	var lotID, target string
	err = tx.QueryRow(ctx, `SELECT l.lot_id,u.id FROM lots l JOIN memberships m ON m.condo_id=l.condo_id JOIN players u ON u.id=m.player_id WHERE l.condo_id=$1 AND l.owner_id=$2 AND u.username=$3 AND u.id<>$2`, p.Condo, p.ID, strings.ToLower(strings.TrimSpace(in.Username))).Scan(&lotID, &target)
	if errors.Is(err, pgx.ErrNoRows) {
		fail(w, 404, "Jogador ou terreno não encontrado.")
		return
	}
	if err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	if in.Allow && p.OriginalVilla && lotID=="N3" {
		var allowed bool
		if tx.QueryRow(ctx,`SELECT EXISTS(SELECT 1 FROM principal_house_access WHERE player_id=$1)`,target).Scan(&allowed)!=nil || !allowed {
			fail(w,403,"O jogador precisa de autorização administrativa para entrar na casa principal.")
			return
		}
	}
	if in.Allow {
		_, err = tx.Exec(ctx, `INSERT INTO editor_invites(condo_id,lot_id,owner_id,recipient_id) SELECT $1,$2,$3,$4 WHERE NOT EXISTS(SELECT 1 FROM editors WHERE condo_id=$1 AND lot_id=$2 AND player_id=$4) ON CONFLICT DO NOTHING`, p.Condo, lotID, p.ID, target)
	} else {
		_, err = tx.Exec(ctx, `DELETE FROM editor_invites WHERE condo_id=$1 AND lot_id=$2 AND recipient_id=$3`, p.Condo, lotID, target)
		if err == nil {
			_, err = tx.Exec(ctx, `DELETE FROM editors WHERE condo_id=$1 AND lot_id=$2 AND player_id=$3`, p.Condo, lotID, target)
		}
	}
	if err != nil || tx.Commit(ctx) != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	a.hub.broadcast(p.Condo, map[string]any{"type": "world"}, "")
	reply(w, 200, map[string]bool{"ok": true})
}

func (a *app) respondInvite(w http.ResponseWriter, r *http.Request, p player) {
	var in struct {
		ID     string
		Accept bool
	}
	if !read(w, r, &in) {
		return
	}
	ctx := r.Context()
	tx, err := a.db.Begin(ctx)
	if err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	defer tx.Rollback(ctx)
	if _, err = tx.Exec(ctx, `SELECT pg_advisory_xact_lock(672220)`); err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	var lotID string
	err = tx.QueryRow(ctx, `DELETE FROM editor_invites i USING lots l WHERE i.id::text=$1 AND i.recipient_id=$2 AND i.condo_id=$3 AND l.condo_id=i.condo_id AND l.lot_id=i.lot_id AND l.owner_id=i.owner_id RETURNING i.lot_id`, in.ID, p.ID, p.Condo).Scan(&lotID)
	if errors.Is(err, pgx.ErrNoRows) {
		fail(w, 404, "Convite inexistente ou cancelado.")
		return
	}
	if err != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	if in.Accept && p.OriginalVilla && lotID=="N3" {
		var allowed bool
		if tx.QueryRow(ctx,`SELECT EXISTS(SELECT 1 FROM principal_house_access WHERE player_id=$1)`,p.ID).Scan(&allowed)!=nil || !allowed {
			fail(w,403,"Acesso à casa principal não autorizado.")
			return
		}
	}
	if in.Accept {
		_, err = tx.Exec(ctx, `INSERT INTO editors VALUES($1,$2,$3) ON CONFLICT DO NOTHING`, p.Condo, lotID, p.ID)
	}
	if err != nil || tx.Commit(ctx) != nil {
		fail(w, 503, "Tente novamente.")
		return
	}
	a.hub.broadcast(p.Condo, map[string]any{"type": "world"}, "")
	reply(w, 200, map[string]bool{"ok": true})
}
