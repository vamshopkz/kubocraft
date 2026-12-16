// Игра с другом без серверов: устройства находят друг друга по коду из 6 цифр
// (через бесплатный «почтовый ящик» MQTT, только для знакомства), а дальше говорят напрямую (WebRTC):
// блоки, движения, чат и ГОЛОС идут прямо от друга к другу.
import { G } from './g.js?v=0.4.0';
import { VERSION } from './version.js?v=0.4.0';

export const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const ROOT = 'kubocraft/v1/r/';
export const SRV = 'kubocraft/v1/srv/';   // открытые сервера (миры игроков)
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
const enc = new TextEncoder(), dec = new TextDecoder();

function strBytes(s) { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; }
function varLen(n) { const out = []; do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; out.push(d); } while (n > 0); return out; }
function packet(type, body) { return new Uint8Array([type, ...varLen(body.length), ...body]); }

// крошечный MQTT-клиент (только то, что нужно игре). will — «прощальное письмо», если вкладку закрыли
export class Link {
  constructor(url, onMsg, onUp, will) { this.url = url; this.onMsg = onMsg; this.onUp = onUp; this.will = will; this.buf = new Uint8Array(0); this.ok = false; this.subs = new Set(); this.pid = 1; this.connect(); }
  connect() {
    let ws;
    try { ws = new WebSocket(this.url, ['mqtt']); } catch { return this.retry(); }
    this.ws = ws; ws.binaryType = 'arraybuffer';
    ws.onopen = () => {
      const id = 'kc' + Math.random().toString(36).slice(2, 10);
      const w = this.will;
      const body = [...strBytes('MQTT'), 4, w ? 0x02 | 0x04 | 0x20 : 0x02, 0, 60, ...strBytes(id)];
      if (w) { const m = enc.encode(JSON.stringify(w.msg)); body.push(...strBytes(w.topic), m.length >> 8, m.length & 255, ...m); }
      ws.send(packet(0x10, body));
    };
    ws.onmessage = (ev) => { const d = new Uint8Array(ev.data), b = new Uint8Array(this.buf.length + d.length); b.set(this.buf); b.set(d, this.buf.length); this.buf = b; this.parse(); };
    ws.onclose = () => { this.ok = false; clearInterval(this.ping); if (!this.closed) this.retry(); };
    ws.onerror = () => { try { ws.close(); } catch { /* */ } };
  }
  retry() { clearTimeout(this.rt); this.rt = setTimeout(() => this.connect(), 3000 + Math.random() * 3000); }
  close() { this.closed = true; clearInterval(this.ping); clearTimeout(this.rt); try { this.ws.close(); } catch { /* */ } }
  parse() {
    for (;;) {
      const b = this.buf; if (b.length < 2) return;
      let mul = 1, len = 0, i = 1, byte;
      do { if (i >= b.length) return; byte = b[i++]; len += (byte & 127) * mul; mul *= 128; } while (byte & 128);
      if (b.length < i + len) return;
      const type = b[0] >> 4, body = b.subarray(i, i + len); this.buf = b.slice(i + len);
      if (type === 2) {
        this.ok = true; this.ping = setInterval(() => this.raw(new Uint8Array([0xC0, 0])), 25000);
        for (const t of this.subs) this.sendSub(t);
        this.onUp && this.onUp();
      } else if (type === 3) {
        const tl = (body[0] << 8) | body[1], topic = dec.decode(body.subarray(2, 2 + tl)); let off = 2 + tl; if ((b[0] >> 1) & 3) off += 2;
        const raw = body.subarray(off), retained = !!(b[0] & 1);
        let m = null;
        if (raw.length) { try { m = JSON.parse(dec.decode(raw)); } catch { continue; } }
        try { this.onMsg(topic, m, retained); } catch (e) { console.warn(e); }
      }
    }
  }
  raw(p) { if (this.ok && this.ws && this.ws.readyState === 1) this.ws.send(p); }
  sendSub(t) { const id = (this.pid = (this.pid % 60000) + 1); this.raw(packet(0x82, [id >> 8, id & 255, ...strBytes(t), 0])); }
  sub(t) { this.subs.add(t); if (this.ok) this.sendSub(t); }
  // retain — письмо «лежит» в ящике, пока его не заменят; obj = null — стереть
  pub(t, obj, retain) { this.raw(packet(retain ? 0x31 : 0x30, [...strBytes(t), ...(obj === null ? [] : enc.encode(JSON.stringify(obj)))])); }
  unsub(t) { this.subs.delete(t); const id = (this.pid = (this.pid % 60000) + 1); this.raw(packet(0xA2, [id >> 8, id & 255, ...strBytes(t)])); }
}

// что хозяин пересылает остальным игрокам в мире
const FWD = new Set(['b', 'p', 'armor', 'c', 'sys', 'voice', 'chest', 'hello']);
const rnd = () => Math.random().toString(36).slice(2, 8);
const myNick = (def) => G.settings.nick || def;

// Сеть: хозяин мира соединяется напрямую с каждым гостем (их может быть несколько — «сервер»),
// и пересылает каждому, что делают остальные.
export class Net {
  constructor() {
    this.id = Math.random().toString(36).slice(2, 10);
    this.links = [];
    this.code = null; this.role = null;
    this.peers = new Map();    // прямые соединения: id → { pc, dc, relay, connected, … }
    this.players = new Map();  // другие игроки в мире: id → { nick, pos, avatar, … }
    this.state = 'idle';
    this.voiceOn = false; this.mic = null;
    this.onStatus = null;
    this.seen = new Set();
    this.server = null;        // { name, max } — мир открыт как сервер
    this.srvLinks = [];
  }
  get connected() { for (const p of this.peers.values()) if (p.connected) return true; return false; }
  get relay() { for (const p of this.peers.values()) if (p.connected && p.relay) return true; return false; }
  // первый из игроков — для старых мест, где «друг» один
  get friend() { return this.players.values().next().value || null; }
  count() { return this.players.size + 1; }
  player(key) {
    let p = this.players.get(key);
    if (!p) { p = { nick: 'Игрок', pos: null }; this.players.set(key, p); }
    return p;
  }

  statusText() {
    const names = [...this.players.values()].map((p) => p.nick);
    return {
      idle: 'Нажми «Показать код» или введи код друга.',
      wait: this.server ? `Сервер «${this.server.name}» открыт. Код: ${this.code}. Ждём игроков…` : `Код: ${this.code}. Скажи его другу — пусть введёт у себя.`,
      joining: 'Ищу мир…',
      linking: 'Соединяемся напрямую…',
      online: (names.length > 1 ? `В мире ${names.length + 1} ${names.length + 1 < 5 ? 'игрока' : 'игроков'}: ${names.join(', ')}` : `Вы играете вместе${names[0] ? ' с ' + names[0] : ''}!`) + (this.relay ? ' (через запасной путь, голоса нет)' : ''),
      lost: 'Связь пропала.',
      full: 'На сервере нет мест. Попробуй позже.',
      fail: 'Не получилось соединиться. Попробуйте ещё раз.',
    }[this.state];
  }
  setState(s) { this.state = s; this.onStatus && this.onStatus(); G.ui && G.ui.updateVoice(); }

  links_() {
    if (!this.links.length) this.links = BROKERS.map((u) => new Link(u, (t, m) => this.onSignal(t, m)));
    return this.links;
  }
  sig(topic, m) {
    m.from = this.id; m.n = rnd();
    for (const l of this.links_()) l.pub(ROOT + this.code + '/' + topic, m);
  }

  // хозяин мира: показать код
  host(code) {
    this.leave(true);
    this.code = code || String(100000 + Math.floor(Math.random() * 900000));
    this.role = 'host';
    for (const l of this.links_()) l.sub(ROOT + this.code + '/h');
    this.setState('wait');
  }
  // гость: ввести код
  join(code) {
    this.leave(true);
    this.code = code; this.role = 'guest';
    for (const l of this.links_()) l.sub(ROOT + code + '/g/' + this.id);
    this.setState('joining');
    let tries = 0;
    clearInterval(this.knock);
    const knock = () => this.sig('h', { type: 'knock', nick: myNick('Игрок') });
    this.knock = setInterval(() => {
      if (this.state !== 'joining' || ++tries > 20) { clearInterval(this.knock); if (this.state === 'joining') this.setState('fail'); return; }
      knock();
    }, 1500);
    knock();
  }

  // ---------- сервер: мир виден всем в списке «Серверы» ----------
  openServer(name, max) {
    if (this.role !== 'host' || !this.code) this.host();
    this.closeServer();
    this.server = { name, max };
    const will = { topic: SRV + this.code, msg: { off: 1 } };
    this.srvLinks = BROKERS.map((u) => new Link(u, () => {}, () => this.announce(), will));
    clearInterval(this.srvT);
    this.srvT = setInterval(() => this.announce(), 45000);
    this.setState(this.connected ? 'online' : 'wait');
  }
  announce() {
    if (!this.server || !G.meta) return;
    const m = { name: this.server.name, nick: myNick('Игрок'), code: this.code, n: this.count(), max: this.server.max,
      mode: G.meta.mode, diff: G.meta.diff, hardcore: !!G.meta.hardcore, ver: VERSION, t: Date.now() };
    for (const l of this.srvLinks) l.pub(SRV + this.code, m, true);
  }
  closeServer() {
    clearInterval(this.srvT);
    if (this.server) for (const l of this.srvLinks) l.pub(SRV + this.code, null, true);
    const ls = this.srvLinks;
    setTimeout(() => ls.forEach((l) => l.close()), 800);
    this.srvLinks = [];
    this.server = null;
  }

  leave(silent) {
    clearInterval(this.knock);
    for (const p of this.peers.values()) this.closePeer(p);
    this.peers.clear();
    for (const pl of this.players.values()) if (pl.avatar) G.scene.remove(pl.avatar);
    this.players.clear();
    this.stopMic();
    if (!silent) this.closeServer();
    if (this.role === 'guest' && !silent && G.playing) { this.role = null; G.exitWorld(); }
    this.role = silent ? this.role : null;
    this.code = silent ? this.code : null;
    for (const l of this.links) l.close();
    this.links = []; this.relaySub = false;
    if (!silent) this.setState('idle');
    G.ui && G.ui.updateVoice();
  }
  closePeer(p) {
    clearTimeout(p.relayT);
    p.connected = false;
    if (p.dc) try { p.dc.close(); } catch { /* */ }
    if (p.pc) try { p.pc.close(); } catch { /* */ }
    p.audio.remove();
  }

  newPeer(id, nick) {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const peer = { id, pc, dc: null, relay: false, connected: false, iceQ: [], nick: nick || 'Игрок', audio: document.createElement('audio') };
    peer.audio.autoplay = true;
    document.body.append(peer.audio);
    this.peers.set(id, peer);
    pc.onicecandidate = (e) => { if (e.candidate) this.sig(this.role === 'host' ? 'g/' + id : 'h', { type: 'ice', c: e.candidate, to: id }); };
    pc.ontrack = (e) => { peer.audio.srcObject = e.streams[0] || new MediaStream([e.track]); peer.audio.play().catch(() => {}); };
    pc.onconnectionstatechange = () => {
      if (['failed', 'disconnected', 'closed'].includes(pc.connectionState) && peer.connected && !peer.relay) this.lost(peer);
    };
    // запасной путь, если напрямую не вышло
    peer.relayT = setTimeout(() => { if (!peer.connected) this.startRelay(peer); }, 12000);
    return peer;
  }

  async onSignal(topic, m) {
    if (!m || m.from === this.id || this.seen.has(m.n)) return;
    this.seen.add(m.n);
    if (m.to && m.to !== this.id) return;
    try {
      if (m.type === 'relay') { const p = this.peers.get(m.from); if (p) { if (!p.connected) this.startRelay(p); this.recv(p, m.d); } return; }
      if (this.role === 'host' && m.type === 'knock') {
        if (this.peers.has(m.from)) return;
        const max = this.server ? this.server.max : 8;
        if (this.peers.size + 1 >= max) { this.sig('g/' + m.from, { type: 'full', to: m.from }); return; }
        if (!this.connected) this.setState('linking');
        const peer = this.newPeer(m.from, m.nick);
        const tr = peer.pc.addTransceiver('audio', { direction: 'sendrecv' });
        if (this.mic) tr.sender.replaceTrack(this.mic.getAudioTracks()[0]).catch(() => {});
        this.attachDC(peer, peer.pc.createDataChannel('game', { ordered: true }));
        const offer = await peer.pc.createOffer();
        await peer.pc.setLocalDescription(offer);
        this.sig('g/' + m.from, { type: 'offer', sdp: peer.pc.localDescription, to: m.from, nick: myNick('Хозяин') });
      } else if (this.role === 'guest' && m.type === 'full') {
        clearInterval(this.knock);
        this.setState('full');
      } else if (this.role === 'guest' && m.type === 'offer' && !this.peers.size) {
        clearInterval(this.knock);
        this.setState('linking');
        const peer = this.newPeer(m.from, m.nick);
        peer.pc.ondatachannel = (e) => this.attachDC(peer, e.channel);
        await peer.pc.setRemoteDescription(m.sdp);
        await this.flushIce(peer);
        const ans = await peer.pc.createAnswer();
        await peer.pc.setLocalDescription(ans);
        this.sig('h', { type: 'answer', sdp: peer.pc.localDescription, to: m.from });
      } else if (m.type === 'answer' && this.role === 'host') {
        const peer = this.peers.get(m.from);
        if (!peer || peer.pc.remoteDescription) return;
        await peer.pc.setRemoteDescription(m.sdp);
        await this.flushIce(peer);
      } else if (m.type === 'ice') {
        const peer = this.peers.get(m.from);
        if (!peer) return;
        peer.iceQ.push(m);
        await this.flushIce(peer);
      }
    } catch (e) { console.warn('связь', e); }
  }

  async flushIce(peer) {
    if (!peer.pc || !peer.pc.remoteDescription) return;
    const q = peer.iceQ; peer.iceQ = [];
    for (const m of q) { try { await peer.pc.addIceCandidate(m.c); } catch { /* */ } }
  }

  attachDC(peer, dc) {
    peer.dc = dc;
    dc.onopen = () => this.opened(peer);
    dc.onmessage = (e) => { try { this.recv(peer, JSON.parse(e.data)); } catch { /* */ } };
    dc.onclose = () => { if (peer.connected && !peer.relay) this.lost(peer); };
  }

  startRelay(peer) {
    if (peer.connected) return;
    peer.relay = true;
    if (!this.relaySub) { this.relaySub = true; for (const l of this.links_()) l.sub(ROOT + this.code + '/x/' + this.id); }
    this.opened(peer);
  }

  opened(peer) {
    clearTimeout(peer.relayT);
    if (peer.connected) return;
    peer.connected = true;
    this.player(peer.id).nick = peer.nick;
    this.setState('online');
    this.sendTo(peer, { t: 'hello', nick: myNick(this.role === 'host' ? 'Хозяин' : 'Игрок') });
    if (this.role === 'host') {
      // новенькому — кто уже в мире, и сам мир
      for (const [k, pl] of this.players) if (k !== peer.id) this.sendTo(peer, { t: 'hello', nick: pl.nick, from: k });
      G.sendWorldTo(peer);
      this.announce();
    } else G.ui.addChat(null, 'Соединились! Голос — кнопка с микрофоном вверху.', true);
  }

  lost(peer) {
    if (!this.peers.has(peer.id)) return;
    this.closePeer(peer);
    this.peers.delete(peer.id);
    if (this.role === 'host') {
      this.dropPlayer(peer.id);
      for (const q of this.peers.values()) this.sendTo(q, { t: 'bye', from: peer.id });
      this.announce();
      this.setState(this.connected ? 'online' : 'wait');
    } else {
      for (const pl of this.players.values()) if (pl.avatar) G.scene.remove(pl.avatar);
      this.players.clear();
      this.stopMic();
      this.setState('lost');
      G.ui.addChat(null, 'Связь с хозяином мира пропала.', true);
      G.exitWorld();
    }
    G.ui.updateVoice();
  }
  dropPlayer(key) {
    const pl = this.players.get(key);
    if (!pl) return;
    if (pl.avatar) G.scene.remove(pl.avatar);
    this.players.delete(key);
    G.ui.addChat(null, `${pl.nick} вышел из мира`, true);
  }

  // всем, с кем есть связь
  send(m) { for (const p of this.peers.values()) this.sendTo(p, m); }
  sendTo(peer, m) {
    if (!peer || !peer.connected) return;
    if (peer.relay) { for (const l of this.links) l.pub(ROOT + this.code + '/x/' + peer.id, { type: 'relay', to: peer.id, d: m, from: this.id, n: rnd() }); return; }
    if (peer.dc && peer.dc.readyState === 'open') {
      if (peer.dc.bufferedAmount > 4e6 && m.t === 'p') return;
      peer.dc.send(JSON.stringify(m));
    }
  }

  recv(peer, m) {
    if (!m || !m.t) return;
    let key = peer.id;
    if (this.role === 'host') {
      if (FWD.has(m.t)) { const f = { ...m, from: peer.id }; for (const q of this.peers.values()) if (q !== peer) this.sendTo(q, f); }
    } else if (m.from) key = m.from;   // это другой игрок, хозяин переслал
    this.handle(key, m);
  }

  handle(key, m) {
    if (m.t === 'hello') {
      const p = this.player(key);
      if (p.avatar && p.nick !== m.nick) { G.scene.remove(p.avatar); p.avatar = null; }
      p.nick = m.nick;
      this.onStatus && this.onStatus();
      G.ui.addChat(null, `${m.nick} в игре`, true);
      return;
    }
    if (m.t === 'bye') { this.dropPlayer(m.from); this.onStatus && this.onStatus(); return; }
    if (m.t === 'c') { G.ui.addChat(m.nick || this.player(key).nick, m.text); return; }
    if (m.t === 'sys') { G.ui.addChat(null, m.text, true); return; }
    if (m.t === 'voice') { G.ui.addChat(null, `${this.player(key).nick} ${m.on ? 'включил' : 'выключил'} голос`, true); return; }
    G.onNet(m, key);
  }

  sendChat(text) { this.send({ t: 'c', text, nick: myNick('Игрок') }); }
  chatSystem(text) { this.send({ t: 'sys', text }); }

  // ---------- голос ----------
  async toggleVoice() {
    if (!this.connected) { G.ui.toast('Голос работает, когда играешь с другом'); return; }
    const direct = [...this.peers.values()].filter((p) => p.connected && !p.relay);
    if (!direct.length) { G.ui.toast('Голос не проходит через запасной путь'); return; }
    if (this.voiceOn) { this.stopMic(); }
    else {
      try {
        this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        const track = this.mic.getAudioTracks()[0];
        for (const p of direct) {
          const tr = p.pc.getTransceivers().find((t) => t.receiver.track && t.receiver.track.kind === 'audio') || p.pc.getTransceivers()[0];
          await tr.sender.replaceTrack(track);
          if (tr.direction !== 'sendrecv') tr.direction = 'sendrecv';
          p.audio.play().catch(() => {});
        }
        this.voiceOn = true;
      } catch (e) {
        G.ui.toast('Нет доступа к микрофону — разреши его в браузере');
        this.voiceOn = false;
      }
    }
    this.send({ t: 'voice', on: this.voiceOn });
    G.ui.updateVoice();
  }
  stopMic() {
    if (this.mic) { this.mic.getTracks().forEach((t) => t.stop()); this.mic = null; }
    for (const p of this.peers.values()) if (p.pc) for (const t of p.pc.getTransceivers()) { try { t.sender.replaceTrack(null); } catch { /* */ } }
    this.voiceOn = false;
  }
}

// список открытых серверов
export class ServerList {
  constructor(onChange) {
    this.list = new Map();
    this.onChange = onChange;
    this.links = BROKERS.map((u) => { const l = new Link(u, (t, m, r) => this.onMsg(t, m, r, l)); return l; });
    for (const l of this.links) l.sub(SRV + '+');
  }
  onMsg(t, m, retained, link) {
    const code = t.slice(SRV.length);
    const old = !m || m.off || !m.code || Date.now() - (m.t || 0) > 4 * 60000;
    if (old) this.list.delete(code);
    else this.list.set(code, m);
    // закрытый или давно молчащий сервер — убираем его запись из «ящика», чтобы не копились
    if (retained && m && (m.off || Date.now() - (m.t || 0) > 30 * 60000)) link.pub(t, null, true);
    this.onChange && this.onChange();
  }
  fresh() { return [...this.list.values()].filter((m) => Date.now() - m.t < 4 * 60000).sort((a, b) => b.n - a.n || b.t - a.t); }
  close() { for (const l of this.links) l.close(); }
}
