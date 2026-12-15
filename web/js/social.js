// «Общение»: свой ник, поиск игроков, дружба и приглашения в игру — без своего сервера.
// Письма лежат в бесплатных «почтовых ящиках» MQTT (те же, через которые друзья находят друг друга по коду):
//   nick/<ник>          — кто занял ник
//   on/<id>             — в сети ли игрок (при закрытии вкладки ящик сам пишет «не в сети»)
//   box/<кому>/<от кого> — заявка в друзья, ответ, приглашение в игру
import { G } from './g.js?v=0.2.2';
import { Link, BROKERS } from './net.js?v=0.2.2';
import { saveSettings } from './storage.js?v=0.2.2';

const ROOT = 'kubocraft/v1/';
const LS = 'kc_social';
const FRESH = 10 * 60 * 1000;   // приглашение живёт 10 минут
const rid = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => (b % 36).toString(36)).join('');
export const nickKey = (s) => (s || '').trim().toLowerCase().replace(/[^\p{L}\p{N}_-]/gu, '');

export class Social {
  constructor() {
    let me = null;
    try { me = JSON.parse(localStorage.getItem(LS)); } catch { /* */ }
    this.me = me && me.id ? me : { id: rid(14), nick: '', friends: {}, out: {} };
    this.me.friends = this.me.friends || {}; this.me.out = this.me.out || {};
    this.inbox = new Map();     // от кого → письмо (заявка, приглашение)
    this.online = new Map();    // id → { on, nick, t }
    this.dir = new Map();       // ключ ника → { id, nick, t }
    this.seen = new Set();
    this.links = [];
    this.listeners = new Set();
    this.save();
    if (this.me.nick) this.connect();
  }
  save() { localStorage.setItem(LS, JSON.stringify(this.me)); }
  emit() { for (const f of this.listeners) try { f(); } catch (e) { console.warn(e); } G.ui && G.ui.socialBadge && G.ui.socialBadge(); }
  get ready() { return this.links.some((l) => l.ok); }

  connect() {
    if (this.links.length) return;
    const will = { topic: ROOT + 'on/' + this.me.id, msg: { on: 0, nick: this.me.nick, t: Date.now() } };
    this.links = BROKERS.map((u) => new Link(u, (t, m, r) => this.onMsg(t, m, r), () => this.onUp(), will));
    this.sub(ROOT + 'box/' + this.me.id + '/+');
    for (const id of Object.keys(this.me.friends)) this.sub(ROOT + 'on/' + id);
    clearInterval(this.beat);
    this.beat = setInterval(() => this.hello(), 4 * 60 * 1000);
  }
  sub(t) { for (const l of this.links) l.sub(t); }
  unsub(t) { for (const l of this.links) l.unsub(t); }
  pub(t, m, retain = true) { for (const l of this.links) l.pub(t, m, retain); }
  onUp() { this.hello(); }
  hello() {
    if (!this.me.nick) return;
    this.pub(ROOT + 'on/' + this.me.id, { on: 1, nick: this.me.nick, t: Date.now() });
    this.pub(ROOT + 'nick/' + nickKey(this.me.nick), { id: this.me.id, nick: this.me.nick, t: Date.now() });
  }
  waitUp(ms = 6000) {
    return new Promise((res) => { const t0 = Date.now(); const k = setInterval(() => { if (this.ready || Date.now() - t0 > ms) { clearInterval(k); res(this.ready); } }, 100); });
  }

  // ---------- ник ----------
  async claim(nick) {
    nick = (nick || '').trim();
    const key = nickKey(nick);
    if (key.length < 3 || nick.length > 16) return 'Ник — от 3 до 16 букв или цифр';
    if (key !== nick.toLowerCase().replace(/\s+/g, '')) return 'В нике можно только буквы, цифры, _ и -';
    const had = this.me.nick;
    if (!this.links.length) { this.me.nick = nick; this.connect(); }
    if (!(await this.waitUp())) { this.me.nick = had; if (!had) this.close(); return 'Нет интернета — попробуй ещё раз'; }
    // занят ли ник: смотрим, что лежит в ящике nick/<ник>
    const taken = await new Promise((res) => {
      const t = ROOT + 'nick/' + key;
      let found = null;
      this.probe = (topic, m) => { if (topic === t && m && m.id) found = m; };
      this.sub(t);
      setTimeout(() => { this.probe = null; this.unsub(t); res(found); }, 1600);
    });
    if (taken && taken.id !== this.me.id) { this.me.nick = had; if (!had) this.close(); return 'Этот ник уже занят — придумай другой'; }
    if (had && nickKey(had) !== key) this.pub(ROOT + 'nick/' + nickKey(had), null);
    this.me.nick = nick;
    this.save();
    G.settings.nick = nick; saveSettings(G.settings);
    this.hello();
    this.emit();
    return null;
  }
  close() { for (const l of this.links) l.close(); this.links = []; clearInterval(this.beat); }

  // ---------- поиск ----------
  startSearch() { if (!this.searching) { this.searching = true; this.sub(ROOT + 'nick/+'); this.sub(ROOT + 'on/+'); } }
  stopSearch() {
    if (!this.searching) return;
    this.searching = false;
    this.unsub(ROOT + 'nick/+'); this.unsub(ROOT + 'on/+');
    for (const id of Object.keys(this.me.friends)) this.sub(ROOT + 'on/' + id);
  }
  find(q) {
    const k = nickKey(q);
    return [...this.dir.values()].filter((d) => d.id !== this.me.id && (!k || nickKey(d.nick).includes(k)))
      .sort((a, b) => (nickKey(a.nick).startsWith(k) ? 0 : 1) - (nickKey(b.nick).startsWith(k) ? 0 : 1) || (b.t || 0) - (a.t || 0)).slice(0, 40);
  }
  isOnline(id) { const o = this.online.get(id); return !!(o && o.on); }
  friendsList() {
    return Object.entries(this.me.friends).map(([id, f]) => ({ id, nick: (this.online.get(id) || {}).nick || f.nick, on: this.isOnline(id) }))
      .sort((a, b) => b.on - a.on || a.nick.localeCompare(b.nick));
  }
  requests() { return [...this.inbox.entries()].filter(([, m]) => m.t === 'req').map(([id, m]) => ({ id, nick: m.nick })); }

  // ---------- письма ----------
  send(to, m) { m.nick = this.me.nick; m.at = Date.now(); m.n = rid(8); this.pub(ROOT + 'box/' + to + '/' + this.me.id, m); }
  clearFrom(from) { this.pub(ROOT + 'box/' + this.me.id + '/' + from, null); }
  addFriend(id, nick) {
    if (this.me.friends[id]) return;
    this.send(id, { t: 'req' });
    this.me.out[id] = { nick, at: Date.now() };
    this.save(); this.emit();
  }
  accept(id) {
    const m = this.inbox.get(id);
    this.me.friends[id] = { nick: (m && m.nick) || '?', since: Date.now() };
    delete this.me.out[id];
    this.send(id, { t: 'ok' });
    this.clearFrom(id); this.inbox.delete(id);
    this.sub(ROOT + 'on/' + id);
    this.save(); this.emit();
  }
  decline(id) { this.send(id, { t: 'no' }); this.clearFrom(id); this.inbox.delete(id); this.emit(); }
  removeFriend(id) { delete this.me.friends[id]; this.send(id, { t: 'del' }); this.save(); this.emit(); }
  invite(id, info) { this.send(id, { t: 'inv', ...info }); }
  answer(id, yes) { this.send(id, { t: yes ? 'yes' : 'nope' }); this.clearFrom(id); this.inbox.delete(id); this.emit(); }
  go(id, code) { this.send(id, { t: 'go', code }); }
  cancel(id) { this.send(id, { t: 'cancel' }); }

  onMsg(topic, m, retained) {
    if (this.probe) this.probe(topic, m);
    if (!topic.startsWith(ROOT)) return;
    const parts = topic.slice(ROOT.length).split('/');
    if (parts[0] === 'nick') { if (m && m.id) this.dir.set(parts[1], m); else this.dir.delete(parts[1]); this.emit(); return; }
    if (parts[0] === 'on') {
      if (m) { this.online.set(parts[1], m); if (this.me.friends[parts[1]] && m.nick && this.me.friends[parts[1]].nick !== m.nick) { this.me.friends[parts[1]].nick = m.nick; this.save(); } }
      this.emit(); return;
    }
    if (parts[0] !== 'box' || parts[1] !== this.me.id || !m) return;
    const from = parts[2];
    if (m.n && this.seen.has(from + m.n)) return;
    if (m.n) this.seen.add(from + m.n);
    const fresh = Date.now() - (m.at || 0) < FRESH;
    const ui = G.ui;
    switch (m.t) {
      case 'req':
        if (this.me.friends[from] || this.me.out[from]) { this.inbox.set(from, m); this.accept(from); return; }   // уже дружим или оба позвали
        this.inbox.set(from, m);
        ui && ui.toast(`${m.nick} хочет с тобой дружить — открой «Общение»`, 4000);
        break;
      case 'ok':
        this.me.friends[from] = { nick: m.nick, since: Date.now() }; delete this.me.out[from];
        this.clearFrom(from); this.sub(ROOT + 'on/' + from); this.save();
        ui && ui.toast(`${m.nick} теперь твой друг!`, 4000);
        break;
      case 'no': delete this.me.out[from]; this.clearFrom(from); this.save(); ui && ui.toast(`${m.nick} не принял заявку`); break;
      case 'del': delete this.me.friends[from]; this.clearFrom(from); this.save(); break;
      case 'inv': case 'go':
        if (!fresh || !this.me.friends[from]) { this.clearFrom(from); break; }
        if (m.t === 'go' && G.waitHost && G.waitHost.id === from) { this.clearFrom(from); ui && ui.hostReady(from, m); break; }
        this.inbox.set(from, m);
        ui && ui.showInvite(from, m);
        break;
      case 'cancel': this.inbox.delete(from); this.clearFrom(from); ui && ui.inviteCancelled(from, m); break;
      case 'yes': case 'nope': this.clearFrom(from); ui && ui.inviteAnswer(from, m); break;
    }
    this.emit();
  }
}
