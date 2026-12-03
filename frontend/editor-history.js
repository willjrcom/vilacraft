import {migrateLegacySnapshot,lotOffsetById} from './village-layout.js?v=__BUILD_ID__';
// Bounded local history per account/village or offline map. No session credentials.
// World writes still require the backend's permission and revision checks.
const KEY='vilacraft-editor-history-v1', LIMIT=20, MAX_CHARS=1_500_000;
const empty=()=>({undo:[],redo:[]});
function read(storage){
 try{const x=JSON.parse(storage.getItem(KEY)||'{}');return x&&typeof x==='object'&&!Array.isArray(x)?x:{}}
 catch{return {}}
}
export function historyScope(player,mapId){
 return player?JSON.stringify(['shared',player.id,player.condo]):JSON.stringify(['local',mapId]);
}
export function loadHistory(storage,scope,valid){
 const h=read(storage)[scope];
 const clean=a=>Array.isArray(a)?a.slice(-LIMIT).filter(valid):[];
 return {undo:clean(h?.undo),redo:clean(h?.redo)};
}
export function saveHistory(storage,scope,undo,redo){
 if(!scope)return false;
 try{
  const root=read(storage);root[scope]={undo:undo.slice(-LIMIT),redo:redo.slice(-LIMIT),at:Date.now()};
  let json=JSON.stringify(root);
  for(const k of Object.keys(root).filter(k=>k!==scope&&k!=='__layoutVersion').sort((a,b)=>(root[a]?.at||0)-(root[b]?.at||0))){
   if(json.length<=MAX_CHARS)break;delete root[k];json=JSON.stringify(root);
  }
  while(json.length>MAX_CHARS&&(root[scope].undo.length||root[scope].redo.length)){
   const h=root[scope];(h.undo.length>=h.redo.length?h.undo:h.redo).shift();json=JSON.stringify(root);
  }
  storage.setItem(KEY,json);return true;
 }catch{return false}
}
export function removeHistory(storage,scope){
 try{const root=read(storage);delete root[scope];storage.setItem(KEY,JSON.stringify(root))}catch{}
}
export function snapshotShape(s){
 return !!s&&typeof s==='object'&&Array.isArray(s.objects)&&Array.isArray(s.original)&&s.objects.length<=6400&&s.original.length<=300&&[...s.objects,...s.original].every(o=>o&&typeof o.id==='string');
}
export function sharedEntryShape(e){
 return !!e&&typeof e.id==='string'&&Number.isSafeInteger(e.revision)&&e.revision>=0&&snapshotShape(e.from)&&snapshotShape(e.to);
}
export function forgetLot(stack,id){for(let i=stack.length-1;i>=0;i--)if(stack[i].id===id)stack.splice(i,1)}
export function latestForLot(stack,id){return stack.findLast(e=>e.id===id)}
// Before recording an edit, don't keep a stale chain after another player's edit.
export function protectBeforeEdit(undo,redo,id,revision){
 const prior=[latestForLot(undo,id),latestForLot(redo,id)].filter(Boolean);
 if(prior.some(e=>e.revision!==revision)){forgetLot(undo,id);forgetLot(redo,id)}
}
// Rebase only the next eligible entry after our own acknowledged history action.
export function rebaseHistory(stack,id,revision,state,matches){
 const e=latestForLot(stack,id);
 if(e&&matches(e.to,state))e.revision=revision;
}

// Upgrade all local snapshots once, atomically with the history format marker.
export function migrateStoredHistory(storage){
 const root=read(storage);if(root.__layoutVersion===2)return;
 for(const [key,history] of Object.entries(root)){
  if(!history||typeof history!=='object')continue;
  let scope=[];try{scope=JSON.parse(key)}catch{}
  const shared=Array.isArray(scope)&&scope[0]==='shared';
  for(const list of [history.undo,history.redo])if(Array.isArray(list))for(let i=0;i<list.length;i++){
   const entry=list[i];if(!entry||typeof entry!=='object')continue;
   if(shared&&entry.from&&entry.to){list[i]={...entry,from:migrateLegacySnapshot(entry.from),to:migrateLegacySnapshot(entry.to),revision:entry.revision+(lotOffsetById(entry.id)?1:0)}}
   else list[i]=migrateLegacySnapshot(entry);
  }
 }
 root.__layoutVersion=2;storage.setItem(KEY,JSON.stringify(root));
}
