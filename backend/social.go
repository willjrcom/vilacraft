package main

import (
 "context"
 "net/http"
 "strings"
)

type friendEntry struct {
 Username string `json:"username"`
 Kind string `json:"kind"`
}
func (a *app) social(ctx context.Context,p player)([]friendEntry,[]string,bool,error){
 friends:=[]friendEntry{};visitors:=[]string{};var archived bool
 rows,err:=a.db.Query(ctx,`SELECT u.username,CASE WHEN f.accepted THEN 'accepted' WHEN f.requester_id=$2 THEN 'sent' ELSE 'received' END FROM friendships f JOIN players u ON u.id=CASE WHEN f.requester_id=$2 THEN f.recipient_id ELSE f.requester_id END WHERE f.condo_id=$1 AND (f.requester_id=$2 OR f.recipient_id=$2)`,p.Condo,p.ID)
 if err!=nil{return nil,nil,false,err}
 for rows.Next(){var f friendEntry;if err=rows.Scan(&f.Username,&f.Kind);err!=nil{rows.Close();return nil,nil,false,err};friends=append(friends,f)}
 err=rows.Err();rows.Close();if err!=nil{return nil,nil,false,err}
 rows,err=a.db.Query(ctx,`SELECT u.username FROM visitors v JOIN lots l USING(condo_id,lot_id) JOIN players u ON u.id=v.player_id WHERE l.condo_id=$1 AND l.owner_id=$2 ORDER BY u.username`,p.Condo,p.ID)
 if err!=nil{return nil,nil,false,err}
 for rows.Next(){var name string;if err=rows.Scan(&name);err!=nil{rows.Close();return nil,nil,false,err};visitors=append(visitors,name)}
 err=rows.Err();rows.Close();if err!=nil{return nil,nil,false,err}
 err=a.db.QueryRow(ctx,`SELECT EXISTS(SELECT 1 FROM lot_archives WHERE condo_id=$1 AND player_id=$2)`,p.Condo,p.ID).Scan(&archived)
 return friends,visitors,archived,err
}
func (a *app) friendAction(w http.ResponseWriter,r *http.Request,p player){
 var in struct{Username,Action string};if !read(w,r,&in){return}
 ctx:=r.Context();var id string
 err:=a.db.QueryRow(ctx,`SELECT u.id FROM players u JOIN memberships m ON m.player_id=u.id WHERE m.condo_id=$1 AND u.username=$2 AND u.id<>$3`,p.Condo,strings.ToLower(strings.TrimSpace(in.Username)),p.ID).Scan(&id)
 if err!=nil{fail(w,404,"Morador não encontrado.");return}
 switch in.Action{
 case "invite":_,err=a.db.Exec(ctx,`INSERT INTO friendships(condo_id,requester_id,recipient_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING`,p.Condo,p.ID,id)
 case "accept":_,err=a.db.Exec(ctx,`UPDATE friendships SET accepted=true WHERE condo_id=$1 AND recipient_id=$2 AND requester_id=$3`,p.Condo,p.ID,id)
 case "decline","remove":_,err=a.db.Exec(ctx,`DELETE FROM friendships WHERE condo_id=$1 AND ((requester_id=$2 AND recipient_id=$3) OR (recipient_id=$2 AND requester_id=$3))`,p.Condo,p.ID,id)
 default:fail(w,400,"Ação inválida.");return
 }
 if err!=nil{fail(w,503,"Tente novamente.");return}
 a.hub.broadcast(p.Condo,map[string]any{"type":"world"},"");reply(w,200,map[string]bool{"ok":true})
}
func (a *app) visitorAction(w http.ResponseWriter,r *http.Request,p player){
 var in struct{Username,Action string};if !read(w,r,&in){return}
 ctx:=r.Context();tx,err:=a.db.Begin(ctx);if err!=nil{fail(w,503,"Tente novamente.");return};defer tx.Rollback(ctx)
 if _,err=tx.Exec(ctx,`SELECT pg_advisory_xact_lock(672220)`);err!=nil{fail(w,503,"Tente novamente.");return}
 var lot string
 if err=tx.QueryRow(ctx,`SELECT lot_id FROM lots WHERE condo_id=$1 AND owner_id=$2`,p.Condo,p.ID).Scan(&lot);err!=nil{fail(w,403,"Você não possui terreno.");return}
 if p.OriginalVilla && lot=="N3" {fail(w,403,"O acesso à casa principal é gerenciado pelo administrador.");return}
 switch in.Action{
 case "open","invited":_,err=tx.Exec(ctx,`UPDATE lots SET visit_mode=$3 WHERE condo_id=$1 AND lot_id=$2`,p.Condo,lot,in.Action)
 case "allow","revoke":
  var id string
  if err=tx.QueryRow(ctx,`SELECT u.id FROM players u JOIN memberships m ON m.player_id=u.id WHERE m.condo_id=$1 AND u.username=$2 AND u.id<>$3`,p.Condo,strings.ToLower(strings.TrimSpace(in.Username)),p.ID).Scan(&id);err!=nil{fail(w,404,"Morador não encontrado.");return}
  if in.Action=="allow"{_,err=tx.Exec(ctx,`INSERT INTO visitors(condo_id,lot_id,player_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING`,p.Condo,lot,id)}else{_,err=tx.Exec(ctx,`DELETE FROM visitors WHERE condo_id=$1 AND lot_id=$2 AND player_id=$3`,p.Condo,lot,id)}
 default:fail(w,400,"Ação inválida.");return
 }
 if err!=nil||tx.Commit(ctx)!=nil{fail(w,503,"Tente novamente.");return}
 a.hub.broadcast(p.Condo,map[string]any{"type":"world"},"");reply(w,200,map[string]bool{"ok":true})
}
func (a *app) restrictedLots(ctx context.Context,p player)([]box,error){
 rows,err:=a.db.Query(ctx,`SELECT l.lot_id FROM lots l WHERE l.condo_id=$1 AND CASE WHEN $3 AND l.lot_id='N3' THEN l.owner_id IS DISTINCT FROM $2 AND NOT EXISTS(SELECT 1 FROM principal_house_access h WHERE h.player_id=$2) ELSE l.owner_id<>$2 AND l.visit_mode='invited' AND NOT EXISTS(SELECT 1 FROM editors e WHERE e.condo_id=l.condo_id AND e.lot_id=l.lot_id AND e.player_id=$2) AND NOT EXISTS(SELECT 1 FROM visitors v WHERE v.condo_id=l.condo_id AND v.lot_id=l.lot_id AND v.player_id=$2) END`,p.Condo,p.ID,p.OriginalVilla)
 if err!=nil{return nil,err};defer rows.Close()
 var boxes []box
 for rows.Next(){var id string;if err=rows.Scan(&id);err!=nil{return nil,err};if b,ok:=lotBounds(id);ok{boxes=append(boxes,b)}}
 return boxes,rows.Err()
}
func forbiddenPosition(boxes []box,x,z float64)bool{
 for _,b:=range boxes{if x>b.L&&x<b.R&&z>b.T&&z<b.B{return true}}
 return false
}
