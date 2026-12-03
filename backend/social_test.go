package main

import (
 "encoding/json"
 "testing"
)
func TestConstructionTranslation(t *testing.T) {
 raw:=json.RawMessage(`[{"id":"chair1","type":"chair","x":22.06,"y":0,"z":0,"w":0.5,"h":0.9,"d":0.5,"angle":0,"color":1}]`)
 moved,ok:=translateConstruction(raw,"N4","N5")
 if !ok {t.Fatal("valid construction was rejected")}
 var objects []object
 if json.Unmarshal(moved,&objects)!=nil||len(objects)!=1||objects[0].X<42.059||objects[0].X>42.061 {t.Fatal("relative position not preserved")}
 if _,ok=translateConstruction(raw,"N4","invalid");ok {t.Fatal("invalid target accepted")}
 if !forbiddenPosition([]box{{L:0,R:1,T:0,B:1}},.5,.5)||forbiddenPosition([]box{{L:0,R:1,T:0,B:1}},2,.5){t.Fatal("visit boundary invalid")}
}
