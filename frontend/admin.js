import {uiIcon} from './ui-icons.js?v=__BUILD_ID__';
import {drawPlotMap} from './plot-map.js?v=__BUILD_ID__';
import {createLots} from './village-layout.js?v=__BUILD_ID__';

const $ = id => document.getElementById(id);
let players=[], lots=[], action=null, busy=false;
const lotNames=new Map(createLots().map(l=>[l.id,l.id==='N3'?'Norte · terreno 3':l.name]));
const lotName=p=>p.protected?'Casa do Gazalzão':lotNames.get(p.lot)||'Sem terreno';
async function api(path,method='GET',data){
 const response=await fetch('/api/admin/'+path,{method,cache:'no-store',credentials:'same-origin',...(data?{headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})});
 const body=await response.json().catch(()=>({}));
 if(!response.ok)throw Object.assign(Error(body.error||'Servidor indisponível.'),{status:response.status});
 return body;
}
function showLogin(message=''){
 $('loginPanel').hidden=false;$('dashboard').hidden=true;$('logout').hidden=true;$('loginError').textContent=message;$('loginForm').elements.password.value='';
 if($('actionDialog').open)$('actionDialog').close();players=[];lots=[];action=null;$('players').replaceChildren();
}
function showDashboard(){
 $('loginPanel').hidden=true;$('dashboard').hidden=false;$('logout').hidden=false;
}
function button(label,icon,handler,kind='',iconOnly=false){
 const b=document.createElement('button');b.type='button';b.className=kind+(iconOnly?' icon-btn':'');b.title=label;b.setAttribute('aria-label',label);b.append(uiIcon(icon));if(!iconOnly)b.append(document.createTextNode(label));b.onclick=handler;return b;
}
function element(tag,cls,content){
 const node=document.createElement(tag);node.className=cls;if(content!==undefined)node.textContent=content;return node;
}
function render(){
 $('countPlayers').textContent=players.length;
 $('countAccess').textContent=players.filter(p=>p.houseAccess).length;
 $('countHouses').textContent=players.filter(p=>!p.protected&&(p.hasConstruction||p.archived)).length;
 const original=players.find(p=>p.originalVilla);
 $('inviteLink').hidden=!original;if(original)$('inviteLink').href='/?vila='+encodeURIComponent(original.condo);
 const query=$('search').value.trim().toLocaleLowerCase('pt-BR');
 const filter=$('filter').value;
 const visible=players.filter(p=>(!query||(p.name+' '+p.username).toLocaleLowerCase('pt-BR').includes(query))&&
 (filter==='all'||filter==='original'&&p.originalVilla||filter==='allowed'&&p.houseAccess||filter==='denied'&&p.originalVilla&&!p.houseAccess||filter==='other'&&!p.originalVilla));
 $('players').replaceChildren();
 if(!visible.length){$('players').append(element('p','empty','Nenhum jogador encontrado.'));return;}
 for(const p of visible){
  const row=element('article','player');
  const identity=element('div','player-info');identity.append(element('strong','',p.name),element('span','muted','@'+p.username+' · '+(p.originalVilla?'Vila original':'Outra vila')));
  const label=p.protected?'Proprietário':!p.originalVilla?'Outra vila':p.houseAccess?'Autorizado':'Sem acesso';
  const access=element('div','');access.append(element('span','badge '+(p.houseAccess?'allowed':p.originalVilla?'denied':''),label));
  const land=element('div','land');land.append(element('strong','',lotName(p)),element('p','muted',p.protected?'Casa protegida':p.archived?'Construção guardada':p.hasConstruction?p.objectCount+' itens':'Sem construção'));
  const actions=element('div','actions');
  if(p.originalVilla&&!p.protected)actions.append(button(p.houseAccess?'Revogar':'Autorizar',p.houseAccess?'close':'check',()=>openAction('access',p),p.houseAccess?'':'primary'));
  if(!p.protected){
   const move=button(p.lot?'Trocar terreno':'Atribuir terreno','entrygates',()=>openAction('move',p),'',true);
   move.disabled=!lots.some(l=>l.condo===p.condo&&l.available);actions.append(move);
   const del=button('Excluir construção','trash',()=>openAction('delete',p),'danger',true);
   del.disabled=!p.hasConstruction&&!p.archived;actions.append(del);
  }else actions.append(element('span','muted','Alterações protegidas'));
  row.append(identity,access,land,actions);$('players').append(row);
 }
}
async function refresh(){
 $('refresh').disabled=true;
 try{const world=await api('world');players=world.players;lots=world.lots;showDashboard();$('error').textContent='';render();}
 catch(error){if(error.status===401||error.status===503&&error.message.includes('Painel desativado'))showLogin(error.message);else $('error').textContent=error.message;}
 finally{$('refresh').disabled=false;}
}
function drawMove(){
 const {p,selected}=action;
 const state=new Map(lots.filter(l=>l.condo===p.condo).map(l=>[l.id,{owner:l.available?'':l.owner||'reserved',ownerName:l.ownerName||'Reservado'}]));
 drawPlotMap($('lotMap'),state,selected,id=>{action.selected=id;$('lotSelect').value=id;drawMove()},p.originalVilla);
 $('destination').textContent=selected?'Novo terreno: '+lotNames.get(selected):'Selecione um lote verde.';
 $('dialogAccept').disabled=busy||!selected;
}
function openAction(kind,p){
 action={kind,p,selected:''};
 $('dialogError').textContent='';$('moveFields').hidden=kind!=='move';
 const name=p.name+' (@'+p.username+')';
 $('dialogTitle').textContent=kind==='move'?'Trocar terreno':kind==='delete'?'Excluir construção':p.houseAccess?'Revogar acesso':'Autorizar acesso';
 $('dialogText').textContent=kind==='move'?name+' — a construção e a fachada serão transferidas para um terreno livre da mesma vila, se couberem.':kind==='delete'?name+' — a construção será removida, mas a conta e o terreno serão mantidos. Uma cópia de segurança ficará no servidor.':p.houseAccess?'Impedir '+name+' de entrar na casa principal? Eventuais permissões de edição da casa também serão removidas.':'Permitir que '+name+' visite a casa principal? A autorização não concede edição.';
 $('dialogAccept').textContent=kind==='delete'?'Excluir construção':kind==='move'?'Confirmar terreno':p.houseAccess?'Revogar acesso':'Autorizar acesso';
 $('dialogAccept').className=kind==='delete'?'danger':'primary';$('dialogAccept').disabled=false;
 if(kind==='move'){
  const select=$('lotSelect');select.replaceChildren(new Option('Selecione um terreno',''));
  for(const l of lots.filter(l=>l.condo===p.condo&&l.available))select.append(new Option(lotNames.get(l.id),l.id));
  select.value='';drawMove();
 }
 $('actionDialog').showModal();
}
$('lotSelect').onchange=()=>{if(action?.kind==='move'){action.selected=$('lotSelect').value;drawMove()}};
$('dialogClose').append(uiIcon('close'));
$('dialogClose').onclick=()=>{if(!busy)$('actionDialog').close()};
$('actionDialog').addEventListener('cancel',event=>{if(busy)event.preventDefault()});
$('dialogAccept').onclick=async()=>{
 if(!action||busy)return;
 const {kind,p,selected}=action;busy=true;$('dialogClose').disabled=$('dialogAccept').disabled=$('lotSelect').disabled=true;$('dialogError').textContent='';
 try{
  const route='players/'+encodeURIComponent(p.id)+'/';
  if(kind==='access')await api(route+'house-access','PUT',{allow:!p.houseAccess});
  else if(kind==='move')await api(route+'move','POST',{from:p.lot,lot:selected,revision:p.revision});
  else await api(route+'construction/delete','POST',{from:p.lot,revision:p.revision,confirm:true});
  $('actionDialog').close();$('status').textContent=kind==='access'?'Permissão atualizada.':kind==='move'?'Terreno atualizado.':'Construção excluída. Cópia de segurança guardada.';
  await refresh();
 }catch(error){
  if(error.status===401)showLogin(error.message);else $('dialogError').textContent=error.message;
 }finally{busy=false;$('dialogClose').disabled=$('lotSelect').disabled=false;$('dialogAccept').disabled=kind==='move'&&!selected;}
};
$('houseIcon').append(uiIcon('entrygates'));$('refresh').prepend(uiIcon('rotate'));
$('search').oninput=render;$('filter').onchange=render;$('refresh').onclick=refresh;
$('loginForm').onsubmit=async event=>{
 event.preventDefault();$('loginButton').disabled=true;$('loginError').textContent='';
 const form=event.currentTarget;
 try{await api('login','POST',{username:form.elements.username.value.trim(),password:form.elements.password.value});form.elements.password.value='';showDashboard();await refresh();}
 catch(error){$('loginError').textContent=error.message;}
 finally{$('loginButton').disabled=false;}
};
$('logout').onclick=async()=>{try{await api('logout','POST');showLogin()}catch(error){if(error.status===401)showLogin();else $('error').textContent=error.message}};
try{await api('session');showDashboard();await refresh()}catch(error){showLogin(error.status===401?'':error.message)}
