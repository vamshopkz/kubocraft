// Игра с другом без серверов: устройства находят друг друга по коду из 6 цифр
// (через бесплатный «почтовый ящик» MQTT, только для знакомства), а дальше говорят напрямую (WebRTC):
// блоки, движения, чат и ГОЛОС идут прямо от друга к другу.
import { G } from './g.js?v=0.2.2';

export const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const ROOT = 'kubocraft/v1/r/';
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

export class Net {
  constructor() {
    this.id = Math.random().toString(36).slice(2, 10);
    this.links = [];
    this.code = null; this.role = null; this.pc = null; this.dc = null;
    this.connected = false; this.state = 'idle';
    this.voiceOn = false; this.mic = null;
    this.friend = null;
    this.onStatus = null;
    this.seen = new Set();
    this.relay = false;
    this.audio = document.createElement('audio');
    this.audio.autoplay = true;
    document.body.append(this.audio);
  }

  statusText() {
    return {
      idle: 'Нажми «Показать код» или введи код друга.',
      wait: `Код: ${this.code}. Скажи его другу — пусть введёт у себя.`,
      joining: 'Ищу друга…',
      linking: 'Соединяемся напрямую…',
      online: `Вы играете вместе${this.friend ? ' с ' + (this.friend.nick || 'другом') : ''}!${this.relay ? ' (через запасной путь, голоса нет)' : ''}`,
      lost: 'Связь пропала.',
      fail: 'Не получилось соединиться. Попробуйте ещё раз.',
    }[this.state];
  }
  setState(s) { this.state = s; this.onStatus && this.onStatus(); G.ui && G.ui.updateVoice(); }

  links_() {
    if (!this.links.length) this.links = BROKERS.map((u) => new Link(u, (t, m) => this.onSignal(t, m)));
    return this.links;
  }
  sig(topic, m) {
    m.from = this.id; m.n = Math.random().toString(36).slice(2, 8);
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
    this.knock = setInterval(() => {
      if (this.state !== 'joining' || ++tries > 20) { clearInterval(this.knock); if (this.state === 'joining') this.setState('fail'); return; }
      this.sig('h', { type: 'knock', nick: G.settings.nick || 'Друг' });
    }, 1500);
    this.sig('h', { type: 'knock', nick: G.settings.nick || 'Друг' });
  }

  leave(silent) {
    clearInterval(this.knock); clearTimeout(this.relayT);
    if (this.dc) try { this.dc.close(); } catch { /* */ }
    if (this.pc) try { this.pc.close(); } catch { /* */ }
    this.stopMic();
    this.pc = null; this.dc = null; this.connected = false; this.relay = false; this.iceQ = []; this.peer = null;
    if (this.friend && this.friend.avatar) G.scene.remove(this.friend.avatar);
    this.friend = null;
    if (this.role === 'guest' && !silent && G.playing) { this.role = null; G.exitWorld(); }
    this.role = silent ? this.role : null;
    this.code = silent ? this.code : null;
    for (const l of this.links) l.close();
    this.links = [];
    if (!silent) this.setState('idle');
    G.ui && G.ui.updateVoice();
  }

  newPC(peer) {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    this.pc = pc; this.peer = peer;
    pc.onicecandidate = (e) => { if (e.candidate) this.sig(this.role === 'host' ? 'g/' + peer : 'h', { type: 'ice', c: e.candidate, to: peer }); };
    pc.ontrack = (e) => { this.audio.srcObject = e.streams[0] || new MediaStream([e.track]); this.audio.play().catch(() => {}); };
    pc.onconnectionstatechange = () => {
      if (['failed', 'disconnected', 'closed'].includes(pc.connectionState) && this.connected && !this.relay) this.lost();
    };
    // запасной путь, если напрямую не вышло
    this.relayT = setTimeout(() => { if (!this.connected) this.startRelay(); }, 12000);
    return pc;
  }

  async onSignal(topic, m) {
    if (!m || m.from === this.id || this.seen.has(m.n)) return;
    this.seen.add(m.n);
    try {
      if (m.type === 'relay') { if (m.to === this.id) this.onData(m.d); return; }
      if (this.role === 'host' && m.type === 'knock') {
        if (this.connected || this.pc) { if (this.peer !== m.from) return; else return; }
        this.setState('linking');
        const pc = this.newPC(m.from);
        pc.addTransceiver('audio', { direction: 'sendrecv' });
        this.attachDC(pc.createDataChannel('game', { ordered: true }));
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        this.sig('g/' + m.from, { type: 'offer', sdp: pc.localDescription, to: m.from, nick: G.settings.nick || 'Хозяин' });
      } else if (this.role === 'guest' && m.type === 'offer' && m.to === this.id && !this.pc) {
        clearInterval(this.knock);
        this.setState('linking');
        const pc = this.newPC(m.from);
        pc.ondatachannel = (e) => this.attachDC(e.channel);
        await pc.setRemoteDescription(m.sdp);
        await this.flushIce();
        const ans = await pc.createAnswer();
        await pc.setLocalDescription(ans);
        this.sig('h', { type: 'answer', sdp: pc.localDescription, to: m.from });
      } else if (m.type === 'answer' && this.role === 'host' && this.pc && m.from === this.peer) {
        await this.pc.setRemoteDescription(m.sdp);
        await this.flushIce();
      } else if (m.type === 'ice') {
        (this.iceQ = this.iceQ || []).push(m);
        await this.flushIce();
      }
    } catch (e) { console.warn('связь', e); }
  }

  async flushIce() {
    if (!this.pc || !this.pc.remoteDescription || !this.iceQ) return;
    const q = this.iceQ; this.iceQ = [];
    for (const m of q) if (m.from === this.peer) { try { await this.pc.addIceCandidate(m.c); } catch { /* */ } }
  }

  attachDC(dc) {
    this.dc = dc;
    dc.onopen = () => this.opened();
    dc.onmessage = (e) => { try { this.onData(JSON.parse(e.data)); } catch { /* */ } };
    dc.onclose = () => { if (this.connected && !this.relay) this.lost(); };
  }

  startRelay() {
    if (this.connected || !this.peer) { if (!this.peer) this.setState('fail'); return; }
    this.relay = true;
    for (const l of this.links_()) l.sub(ROOT + this.code + '/x/' + this.id);
    this.opened();
  }

  opened() {
    clearTimeout(this.relayT);
    this.connected = true;
    this.friend = { nick: 'Друг', pos: null };
    this.setState('online');
    this.send({ t: 'hello', nick: G.settings.nick || (this.role === 'host' ? 'Хозяин' : 'Гость') });
    if (this.role === 'host') G.sendWorldTo();
    G.ui.addChat(null, 'Друг подключился! Голос — кнопка с микрофоном вверху.', true);
  }

  lost() {
    this.connected = false;
    G.ui.addChat(null, 'Связь с другом пропала.', true);
    if (this.friend && this.friend.avatar) G.scene.remove(this.friend.avatar);
    this.friend = null;
    this.stopMic();
    this.setState('lost');
    if (this.role === 'guest') G.exitWorld();
  }

  send(m) {
    if (!this.connected) return;
    if (this.relay) { for (const l of this.links) l.pub(ROOT + this.code + '/x/' + this.peer, { type: 'relay', to: this.peer, d: m, from: this.id, n: Math.random().toString(36).slice(2, 8) }); return; }
    if (this.dc && this.dc.readyState === 'open') {
      const s = JSON.stringify(m);
      if (this.dc.bufferedAmount > 4e6 && m.t === 'p') return;
      this.dc.send(s);
    }
  }

  onData(m) {
    if (!m || !m.t) return;
    if (m.t === 'hello') { this.friend.nick = m.nick; this.onStatus && this.onStatus(); G.ui.addChat(null, `${m.nick} в игре`, true); return; }
    if (m.t === 'c') { G.ui.addChat(m.nick || this.friend.nick, m.text); return; }
    if (m.t === 'sys') { G.ui.addChat(null, m.text, true); return; }
    if (m.t === 'voice') { G.ui.addChat(null, `${this.friend.nick} ${m.on ? 'включил' : 'выключил'} голос`, true); return; }
    G.onNet(m);
  }

  sendChat(text) { this.send({ t: 'c', text, nick: G.settings.nick || 'Друг' }); }
  chatSystem(text) { this.send({ t: 'sys', text }); }

  // ---------- голос ----------
  async toggleVoice() {
    if (!this.connected) { G.ui.toast('Голос работает, когда играешь с другом'); return; }
    if (this.relay) { G.ui.toast('Голос не проходит через запасной путь'); return; }
    if (this.voiceOn) { this.stopMic(); }
    else {
      try {
        this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        const tr = this.pc.getTransceivers().find((t) => t.receiver.track && t.receiver.track.kind === 'audio') || this.pc.getTransceivers()[0];
        await tr.sender.replaceTrack(this.mic.getAudioTracks()[0]);
        if (tr.direction !== 'sendrecv') tr.direction = 'sendrecv';
        this.voiceOn = true;
        this.audio.play().catch(() => {});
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
    if (this.pc) for (const t of this.pc.getTransceivers()) { try { t.sender.replaceTrack(null); } catch { /* */ } }
    this.voiceOn = false;
  }
}
