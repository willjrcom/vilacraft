/* Same-origin client. A session is kept only in the HttpOnly cookie. */
export class VillageClient {
  constructor(onWorld, onPose, onLeave, onStatus, onPresence = () => {}, onActors = () => {}, onPrank = () => {}) {
    Object.assign(this, {onWorld, onPose, onLeave, onStatus, onPresence, onActors, onPrank});
    this.player = null;
    this.lots = new Map();
    this.pending = Promise.resolve();
    this.socket = null;
    this.generation = 0;
    this.refreshNeeded = false;
  }
  async request(path, method = 'GET', data) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timeout = controller ? setTimeout(() => controller.abort(),15000) : null;
    try {
    const response = await fetch('/api/' + path, {
      method, credentials: 'same-origin', cache: 'no-store', ...(controller ? {signal:controller.signal} : {}),
      ...(data ? {headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)} : {})
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw Object.assign(new Error(body.error || 'Servidor indisponível.'), {status: response.status});
    }
    return await response.json();
    } finally { if(timeout!==null)clearTimeout(timeout); }
  }
  enqueue(run) {
    const result = this.pending.then(run, run);
    this.pending = result.catch(() => {});
    return result;
  }
  enter() {
    return this.enqueue(async () => {
      const world = await this.request('world');
      const oldPlayer = this.player, oldLots = this.lots, oldLimit = this.maxObjectsPerLot;
      this.player = world.player;
      const limit = world.limits?.maxObjectsPerLot;
      this.maxObjectsPerLot = Number.isInteger(limit) && limit >= 1 ? limit : undefined;
      this.lots = new Map(world.lots.map(lot => [lot.id, lot]));
      // The rendered map and its revisions must advance together. Never accept
      // a newer base while an item is being carried or a placement is active.
      let applied;
      try { applied = this.onWorld(world); } catch (error) {
        this.player = oldPlayer;
        this.lots = oldLots;
        this.maxObjectsPerLot = oldLimit;
        this.refreshNeeded = true;
        this.generation++;
        throw error;
      }
      if (applied === false) {
        this.player = oldPlayer;
        this.lots = oldLots;
        this.maxObjectsPerLot = oldLimit;
        return null;
      }
      this.generation++;
      this.refreshNeeded = false;
      return world;
    });
  }
  async login(username, password, register, sex) {
    await this.request('auth/' + (register ? 'register' : 'login'), 'POST', {
      username, password, ...(register && sex ? {sex} : {}), condo: new URLSearchParams(location.search).get('vila') || ''
    });
    await this.enter();
    this.connect();
  }
  async claim(lot) {
    await this.request('lots/claim', 'POST', {lot});
    await this.enter();
  }
  async move(own, lot) {
    await this.pending;
    await this.request('lots/relocate', 'POST', {from:own.id, revision:own.revision, lot});
    await this.enter();
  }
  async release(own) { await this.move(own, ''); }
  async friend(username, action) { await this.request("friends", "POST", {username, action}); await this.enter(); }
  async visitor(username, action) { await this.request("visitors", "POST", {username, action}); await this.enter(); }
  async respondInvite(id, accept) {
    await this.request("editor-invites/respond", "POST", {id, accept});
    await this.enter();
  }
  async grant(username, allow) {
    await this.request('editors', 'POST', {username, allow});
    await this.enter();
  }
  async avatar(photo) {
    await this.request("avatar","POST",{photo});
    await this.enter();
    this.connect();
  }
  async color(color) { return this.profile({color}); }
  async outfit(outfit,color) { await this.request("outfit","POST",{outfit,color}); await this.enter(); this.connect(); }
  async profile(data) {
    await this.request('profile', 'POST', data);
    await this.enter();
    this.connect();
  }
  editable(lot) { return !!this.lots.get(lot)?.editable; }
  setFacade(id, facade) {
    const generation=this.generation, payload=JSON.parse(JSON.stringify(facade));
    return this.enqueue(async()=>{
      const lot=this.lots.get(id);
      if(this.refreshNeeded||generation!==this.generation||!this.player||lot?.owner!==this.player.id)throw new Error('Apenas o proprietário pode personalizar a fachada.');
      try{const result=await this.request('lots/'+id+'/facade','PUT',{revision:lot.revision,facade:payload});Object.assign(lot,result);}
      catch(error){this.refreshNeeded=true;this.generation++;this.onWorld(null);throw error}
    });
  }
  save(id, objects, original) {
    const generation = this.generation;
    const payload = JSON.parse(JSON.stringify({objects, original}));
    return this.enqueue(async () => {
      if (this.refreshNeeded || generation !== this.generation)
        throw new Error('A vila mudou. Atualize antes de editar novamente.');
      const lot = this.lots.get(id);
      if (!lot?.editable) throw new Error('Você não pode editar este terreno.');
      try {
        const result = await this.request('lots/' + id, 'PUT', {revision: lot.revision, ...payload});
        Object.assign(lot, {revision: result.revision, ...payload});
      } catch (error) {
        // An ambiguous network failure might have committed on the server.
        // Never retry this snapshot using a newer revision.
        this.refreshNeeded = true;
        this.generation++;
        this.onWorld(null);
        throw error;
      }
    });
  }
  connect() {
    if (!this.player) return;
    clearTimeout(this.reconnect);
    if (this.socket) {
      this.socket.onclose = null;
      this.socket.close();
    }
    const socket = new WebSocket((location.protocol === 'https:' ? 'wss:' : 'ws:') + '//' + location.host + '/api/ws');
    this.socket = socket;
    this.onStatus('Conectando…');
    socket.onopen = () => { this.onStatus('Conectado'); this.onWorld(null, true); };
    socket.onmessage = event => {
      if (this.socket !== socket) return;
      let data; try {data = JSON.parse(event.data);} catch {return;}
      if (data.type === 'presence') {this.leader = data.leader; this.onPresence(data.players);}
      if (data.type === 'actors' && data.leader === this.leader) this.onActors(data.actors);
      if (data.type === 'pose') this.onPose(data);
      if (data.type === 'leave') this.onLeave(data.id);
      if (data.type === 'world') this.onWorld(null, data.admin === true);
      if (['prank','prank-state','prank-remove','prank-trigger'].includes(data.type)) this.onPrank(data);
    };
    socket.onclose = event => {
      if (this.socket !== socket) return;
      this.leader = null; this.onPresence([]);
      if (event.code === 4001) {this.onStatus('Conta aberta em outro aparelho');return;}
      this.onStatus('Reconectando…');
      this.reconnect = setTimeout(() => this.connect(), 2500);
    };
    socket.onerror = () => socket.close();
  }
  send(pose) {
    if (this.socket?.readyState !== WebSocket.OPEN || this.socket.bufferedAmount >= 8192) return false;
    this.socket.send(JSON.stringify(pose));return true;
  }
  sleep() {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify({type:"sleep"}));
  }
  sendPrank(action) {
    if (this.socket?.readyState !== WebSocket.OPEN || this.socket.bufferedAmount >= 8192) return false;
    this.socket.send(JSON.stringify({type:"prank",action}));
    return true;
  }
  sendActors(actors) {
    if (this.socket?.readyState === WebSocket.OPEN && this.socket.bufferedAmount < 8192 && actors.length) this.socket.send(JSON.stringify({type: "actors", actors}));
  }
  async logout() {
    await this.pending.catch(() => {});
    await this.request('auth/logout', 'POST', {});
    this.player = null;
    clearTimeout(this.reconnect);
    if (this.socket) {this.socket.onclose = null; this.socket.close();}
    location.reload();
  }
}
