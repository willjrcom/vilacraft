/* Same-origin client. A session is kept only in the HttpOnly cookie. */
export class VillageClient {
  constructor(onWorld, onPose, onLeave, onStatus) {
    Object.assign(this, {onWorld, onPose, onLeave, onStatus});
    this.player = null;
    this.lots = new Map();
    this.pending = Promise.resolve();
    this.socket = null;
  }
  async request(path, method = 'GET', data) {
    const response = await fetch('/api/' + path, {
      method, credentials: 'same-origin', cache: 'no-store',
      ...(data ? {headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)} : {})
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw Object.assign(new Error(body.error || 'Servidor indisponível.'), {status: response.status});
    }
    return response.json();
  }
  async enter() {
    const world = await this.request('world');
    this.player = world.player;
    this.lots = new Map(world.lots.map(lot => [lot.id, lot]));
    this.onWorld(world);
    return world;
  }
  async login(username, password, register) {
    await this.request('auth/' + (register ? 'register' : 'login'), 'POST', {
      username, password, condo: new URLSearchParams(location.search).get('vila') || ''
    });
    await this.enter();
    this.connect();
  }
  async claim(lot) {
    await this.request('lots/claim', 'POST', {lot});
    await this.enter();
  }
  async grant(username, allow) {
    await this.request('editors', 'POST', {username, allow});
    await this.enter();
  }
  async color(color) {
    await this.request('profile', 'POST', {color});
    await this.enter();
    this.connect();
  }
  editable(lot) { return !!this.lots.get(lot)?.editable; }
  save(id, objects, original) {
    const run = async () => {
      const lot = this.lots.get(id);
      if (!lot?.editable) throw new Error('Você não pode editar este terreno.');
      const result = await this.request('lots/' + id, 'PUT', {revision: lot.revision, objects, original});
      Object.assign(lot, {revision: result.revision, objects, original});
    };
    this.pending = this.pending.then(run, run);
    return this.pending;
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
    socket.onopen = () => this.onStatus('Conectado');
    socket.onmessage = event => {
      let data; try {data = JSON.parse(event.data);} catch {return;}
      if (data.type === 'pose') this.onPose(data);
      if (data.type === 'leave') this.onLeave(data.id);
      if (data.type === 'world') this.onWorld(null);
    };
    socket.onclose = () => {
      this.onStatus('Reconectando…');
      this.reconnect = setTimeout(() => this.connect(), 2500);
    };
    socket.onerror = () => socket.close();
  }
  send(pose) {
    if (this.socket?.readyState === WebSocket.OPEN && this.socket.bufferedAmount < 8192)
      this.socket.send(JSON.stringify(pose));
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
