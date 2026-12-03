import {uiIcon} from './ui-icons.js?v=__BUILD_ID__';
import {drawPlotMap} from './plot-map.js?v=__BUILD_ID__';
import {createLots} from './village-layout.js?v=__BUILD_ID__';

const $ = id => document.getElementById(id);
let players=[], lots=[], action=null, busy=false, view="access";
const filters={access:[["all","Todos os jogadores"],["original","Vila original"],["allowed","Com acesso"],["denied","Sem acesso"],["editors","Com edição"],["other","Outras vilas"]],land:[["all","Todos os jogadores"],["original","Vila original"],["other","Outras vilas"],["built","Com construção"],["unassigned","Sem terreno"]]};
const savedFilters={access:"all",land:"all"};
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
function playerIdentity(p){
 const identity=element('div','player-info'),initial=element('span','player-monogram',Array.from(p.name||p.username||'?')[0]);
 initial.setAttribute('aria-hidden','true');
 const info=element('div','player-identity');
 info.append(element('strong','',p.name),element('span','muted','@'+p.username+' · '+(p.originalVilla?'Vila original':'Outra vila')));
 identity.append(initial,info);
 return identity;
}
function accessControl(p,editing=false){
 const allowed=editing?p.houseEdit:p.houseAccess;
 const noun=editing?'edição':'acesso';
 if(p.protected||!p.originalVilla){
  const control=element('div','access-fixed'+(p.protected?' owner':''));
  const state=element('div','access-state');
  state.append(element('strong','',p.protected?(editing?'Pode editar':'Proprietário'):'Outra vila'),element('small','',p.protected?(editing?'Edição permanente':'Acesso permanente'):(editing?'Sem edição':'Sem acesso à casa')));
  if(p.protected)control.append(uiIcon('check'));
  control.append(state);
  return control;
 }
 const toggle=element('button','access-toggle');toggle.type='button';toggle.setAttribute('role','switch');
 toggle.setAttribute('aria-checked',String(!!allowed));
 toggle.setAttribute('aria-label',(editing?'Edição':'Acesso')+' de '+p.name+' (@'+p.username+') na casa principal');
 toggle.title=editing?(allowed?'Bloquear edição da casa principal':'Liberar edição da casa principal'):(allowed?'Bloquear acesso à casa principal':'Liberar acesso à casa principal');
 toggle.disabled=editing&&!p.houseAccess;
 const state=element('span','access-state');
 state.append(element('strong','',editing?(allowed?'Edição liberada':'Sem edição'):(allowed?'Acesso liberado':'Sem acesso')),element('small','',toggle.disabled?'Libere a visita primeiro':(allowed?'Bloquear ':'Liberar ')+noun));
 const track=element('span','switch-track');track.setAttribute('aria-hidden','true');track.append(element('span','switch-thumb'));
 toggle.append(state,track);
 toggle.onclick=()=>{if(!toggle.disabled)openAction(editing?'edit':'access',p)};
 return toggle;
}
function landControls(p){
 const land=element('div','land');land.append(element('strong','',lotName(p)),element('p','muted',p.protected?'Casa protegida':p.archived?'Construção guardada':p.hasConstruction?p.objectCount+' itens':'Sem construção'));
 const actions=element('div','player-actions');
 if(!p.protected){
  const move=button(p.lot?'Trocar terreno':'Atribuir terreno','entrygates',()=>openAction('move',p));
  move.disabled=!lots.some(l=>l.condo===p.condo&&l.available);actions.append(move);
  const del=button('Excluir construção','trash',()=>openAction('delete',p),'danger');
  del.disabled=!p.hasConstruction&&!p.archived;actions.append(del);
 }else actions.append(element('span','muted','Alterações protegidas'));
 return [land,actions];
}
function selectView(next){
 savedFilters[view]=$('filter').value||'all';
 if(view!==next){$('status').textContent='';$('error').textContent='';}
 view=next;
 $('accessTab').setAttribute('aria-pressed',String(view==='access'));$('landTab').setAttribute('aria-pressed',String(view==='land'));
 $('houseSummary').hidden=view!=='access';$('accessHead').hidden=view!=='access';$('landHead').hidden=view!=='land';
 $('viewTitle').textContent=view==='access'?'Acesso dos jogadores':'Terrenos dos jogadores';
 $('viewHint').textContent=view==='access'?'Controle visitas e edição da casa principal separadamente.':'Atribua terrenos, transfira ou remova construções.';
 $('filter').replaceChildren(...filters[view].map(([value,label])=>new Option(label,value)));
 $('filter').value=savedFilters[view];
 render();
}
function render(){
 $('countPlayers').textContent=players.length;
 $('countAccess').textContent=players.filter(p=>p.houseAccess).length;
 $('countHouses').textContent=players.filter(p=>!p.protected&&(p.hasConstruction||p.archived)).length;
 const original=players.find(p=>p.originalVilla);
 $('inviteLink').hidden=!original;if(original)$('inviteLink').href='/?vila='+encodeURIComponent(original.condo);
 const query=$('search').value.trim().toLocaleLowerCase('pt-BR');
 const filter=$('filter').value||'all';
 const visible=players.filter(p=>(!query||(p.name+' '+p.username).toLocaleLowerCase('pt-BR').includes(query))&&
 (filter==='all'||filter==='original'&&p.originalVilla||filter==='allowed'&&p.houseAccess||filter==='editors'&&p.houseEdit||filter==='denied'&&p.originalVilla&&!p.houseAccess||filter==='other'&&!p.originalVilla||filter==='built'&&(p.hasConstruction||p.archived)||filter==='unassigned'&&!p.lot));
 $('players').replaceChildren();
 if(!visible.length){$('players').append(element('p','empty','Nenhum jogador encontrado.'));return;}
 for(const p of visible){
  const row=element('article','player player-'+view);
  row.append(playerIdentity(p));
  if(view==='access')row.append(accessControl(p),accessControl(p,true));
  else row.append(...landControls(p));
  $('players').append(row);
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
 const editing=kind==='edit',allowed=editing?p.houseEdit:p.houseAccess;
 const permission=(allowed?'Bloquear ':'Liberar ')+(editing?'edição':'acesso');
 $('dialogTitle').textContent=kind==='move'?'Trocar terreno':kind==='delete'?'Excluir construção':permission;
 $('dialogText').textContent=kind==='move'?name+' — a construção e a fachada serão transferidas para um terreno livre da mesma vila, se couberem.':kind==='delete'?name+' — a construção será removida, mas a conta e o terreno serão mantidos. Uma cópia de segurança ficará no servidor.':editing?(allowed?'Remover a permissão de '+name+' para construir e editar a casa principal? A visita continuará liberada.':'Permitir que '+name+' construa e edite a casa principal diretamente no jogo? Isso não transfere a propriedade.') :p.houseAccess?'Impedir '+name+' de entrar na casa principal? Eventuais permissões de edição da casa também serão removidas.':'Permitir que '+name+' visite a casa principal? A autorização não concede edição.';
 $('dialogAccept').textContent=kind==='delete'?'Excluir construção':kind==='move'?'Confirmar terreno':permission;
 $('dialogAccept').className=kind==='delete'||(kind==='access'||editing)&&allowed?'danger':'primary';$('dialogAccept').disabled=false;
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
 const {kind,p,selected}=action,allow=kind==='edit'?!p.houseEdit:!p.houseAccess;busy=true;$('dialogClose').disabled=$('dialogAccept').disabled=$('lotSelect').disabled=true;$('dialogError').textContent='';
 try{
  const route='players/'+encodeURIComponent(p.id)+'/';
  if(kind==='access'||kind==='edit')await api(route+(kind==='edit'?'house-edit':'house-access'),'PUT',{allow});
  else if(kind==='move')await api(route+'move','POST',{from:p.lot,lot:selected,revision:p.revision});
  else await api(route+'construction/delete','POST',{from:p.lot,revision:p.revision,confirm:true});
  $('actionDialog').close();$('status').textContent=kind==='access'?(allow?'Acesso à casa principal liberado.':'Acesso à casa principal bloqueado.'):kind==='edit'?(allow?'Edição da casa principal liberada.':'Edição bloqueada. O acesso permanece liberado.'):kind==='move'?'Terreno atualizado.':'Construção excluída. Cópia de segurança guardada.';
  await refresh();
 }catch(error){
  if(error.status===401)showLogin(error.message);else $('dialogError').textContent=error.message;
 }finally{busy=false;$('dialogClose').disabled=$('lotSelect').disabled=false;$('dialogAccept').disabled=kind==='move'&&!selected;}
};
$('houseIcon').append(uiIcon('entrygates'));$('refresh').prepend(uiIcon('rotate'));
$('accessTab').prepend(uiIcon('entrygates'));$('landTab').prepend(uiIcon('floors'));
$('accessTab').onclick=()=>selectView('access');$('landTab').onclick=()=>selectView('land');
$('search').oninput=render;$('filter').onchange=render;$('refresh').onclick=refresh;
selectView('access');
$('loginForm').onsubmit=async event=>{
 event.preventDefault();$('loginButton').disabled=true;$('loginError').textContent='';
 const form=event.currentTarget;
 try{await api('login','POST',{username:form.elements.username.value.trim(),password:form.elements.password.value});form.elements.password.value='';showDashboard();await refresh();}
 catch(error){$('loginError').textContent=error.message;}
 finally{$('loginButton').disabled=false;}
};
$('logout').onclick=async()=>{try{await api('logout','POST');showLogin()}catch(error){if(error.status===401)showLogin();else $('error').textContent=error.message}};
try{await api('session');showDashboard();await refresh()}catch(error){showLogin(error.status===401?'':error.message)}
