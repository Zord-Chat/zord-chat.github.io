import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Image as ImageIcon, Mic, Search, Send, Square, Users } from 'lucide-react';
import * as chat from '../lib/chat.js';
import { clockOf, dayLabel, previewOf } from '../lib/format.js';

function Avatar({ name = '?', size = 40 }) {
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {String(name).trim().charAt(0)}
    </span>
  );
}

function PhotoBubble({ path }) {
  const [url, setUrl] = useState(null);
  useEffect(() => { chat.mediaUrl(path).then(setUrl); }, [path]);
  if (!url) return <span className="muted">صورة…</span>;
  return <img src={url} alt="" style={{ maxWidth: 220, borderRadius: 12, display: 'block' }} />;
}

function VoiceBubble({ path }) {
  const [url, setUrl] = useState(null);
  useEffect(() => { chat.mediaUrl(path).then(setUrl); }, [path]);
  if (!url) return <span className="muted">رسالة صوتية…</span>;
  return <audio controls src={url} style={{ maxWidth: 220 }} />;
}

export default function Chats({ me }) {
  const [list, setList] = useState(null);
  const [open, setOpen] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [people, setPeople] = useState([]);
  const [recording, setRecording] = useState(false);
  const bottomRef = useRef(null);
  const recorderRef = useRef(null);

  const load = useCallback(async () => {
    try { setList(await chat.listChats()); } catch (e) { setError(e.message); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const titleOf = useCallback((entry) => {
    if (entry.kind === 'group') return entry.title || 'مجموعة';
    const other = (entry.members || []).find((m) => m.user_id !== me.id);
    return other?.profile?.name || 'محادثة';
  }, [me.id]);

  const openChat = useCallback(async (entry) => {
    setOpen(entry);
    setError(null);
    try {
      setMessages(await chat.listMessages(entry.id));
      chat.markRead(entry.id, me.id);
    } catch (e) { setError(e.message); }
  }, [me.id]);

  useEffect(() => {
    if (!open) return undefined;
    return chat.watchMessages(open.id, (row) => {
      setMessages((prev) => (prev.some((m) => m.id === row.id) ? prev : [...prev, row]));
    });
  }, [open]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ block: 'end' }); }, [messages]);

  async function send(e) {
    e.preventDefault();
    const body = text.trim();
    if (!body || !open) return;
    setText('');
    try {
      const row = await chat.sendText(open.id, me.id, body);
      setMessages((prev) => [...prev, row]);
    } catch (err) { setError(err.message); }
  }

  async function attach(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !open) return;
    try {
      const row = await chat.sendMedia(open.id, me.id, file, 'photo');
      setMessages((prev) => [...prev, row]);
    } catch (err) { setError(err.message); }
  }

  async function toggleVoice() {
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
      const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const chunks = [];
      rec.ondataavailable = (ev) => chunks.push(ev.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        if (!open || blob.size < 800) return;
        const file = new File([blob], 'voice.webm', { type: blob.type });
        try {
          const row = await chat.sendMedia(open.id, me.id, file, 'voice');
          setMessages((prev) => [...prev, row]);
        } catch (err) { setError(err.message); }
      };
      rec.start();
      recorderRef.current = rec;
      setRecording(true);
    } catch (err) { setError(err.message); }
  }

  async function findPeople(q) {
    setSearch(q);
    if (q.trim().length < 2) { setPeople([]); return; }
    try { setPeople((await chat.people(q.trim())).filter((p) => p.id !== me.id)); } catch (e) { setError(e.message); }
  }

  async function startWith(person) {
    try {
      const id = await chat.openDirect(person.id);
      setPeople([]);
      setSearch('');
      await load();
      await openChat({ id, kind: 'direct', members: [{ user_id: me.id }, { user_id: person.id, profile: person }] });
    } catch (e) { setError(e.message); }
  }

  const filtered = useMemo(() => (list || []).filter((c) => titleOf(c).includes(search.trim())), [list, search, titleOf]);

  if (open) {
    return (
      <div className="chat">
        <header className="chat-top">
          <button type="button" className="ghost" onClick={() => { setOpen(null); load(); }} aria-label="رجوع"><ArrowRight size={20} /></button>
          <Avatar name={titleOf(open)} size={34} />
          <div style={{ flex: 1 }}>
            <strong style={{ fontSize: 14 }}>{titleOf(open)}</strong>
            <p style={{ margin: 0, fontSize: 11 }}>{open.kind === 'group' ? 'مجموعة' : 'محادثة'}</p>
          </div>
        </header>

        <div className="thread">
          {messages.map((m, i) => {
            const mine = m.sender_id === me.id;
            const day = dayLabel(m.created_at);
            const newDay = i === 0 || dayLabel(messages[i - 1].created_at) !== day;
            return (
              <div key={m.id}>
                {newDay && <div className="day">{day}</div>}
                <div className={`bubble ${mine ? 'mine' : 'theirs'}`}>
                  {m.kind === 'photo' && <PhotoBubble path={m.media_path} />}
                  {m.kind === 'voice' && <VoiceBubble path={m.media_path} />}
                  {m.kind === 'text' && <span>{m.body}</span>}
                  <time>{clockOf(m.created_at)}</time>
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        {error && <p className="error">{error}</p>}

        <form className="composer" onSubmit={send}>
          <label className="ghost" aria-label="صورة">
            <ImageIcon size={20} />
            <input type="file" accept="image/*" hidden onChange={attach} />
          </label>
          <button type="button" className="ghost" onClick={toggleVoice} aria-label="صوت">
            {recording ? <Square size={18} /> : <Mic size={20} />}
          </button>
          <input className="field" placeholder={recording ? 'يسجل…' : 'اكتب رسالة'} value={text} onChange={(e) => setText(e.target.value)} />
          <button className="primary icon" type="submit" aria-label="إرسال"><Send size={18} /></button>
        </form>
      </div>
    );
  }

  return (
    <div className="chats">
      <div className="search">
        <Search size={16} />
        <input className="field" placeholder="بحث عن محادثة أو شخص" value={search} onChange={(e) => findPeople(e.target.value)} />
      </div>

      {people.length > 0 && (
        <div className="card" style={{ marginBottom: 12 }}>
          <p style={{ margin: '0 0 8px', display: 'flex', alignItems: 'center', gap: 6 }}><Users size={14} /> ابدأ محادثة</p>
          {people.map((p) => (
            <button key={p.id} type="button" className="row" onClick={() => startWith(p)}>
              <Avatar name={p.name} size={32} />
              <span>{p.name}</span>
            </button>
          ))}
        </div>
      )}

      {error && <p className="error">{error}</p>}
      {!list && <p className="muted">لحظة…</p>}
      {list && !filtered.length && <div className="card"><h1>لا محادثات بعد</h1><p>ابحث عن شخص بالاسم أو المعرف في الأعلى وابدأ.</p></div>}

      {filtered.map((c) => (
        <button key={c.id} type="button" className="chat-row" onClick={() => openChat(c)}>
          <Avatar name={titleOf(c)} />
          <div style={{ flex: 1, minWidth: 0, textAlign: 'start' }}>
            <strong style={{ fontSize: 14 }}>{titleOf(c)}</strong>
            <p style={{ margin: 0, fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{previewOf(c.last)}</p>
          </div>
          <div style={{ display: 'grid', justifyItems: 'end', gap: 4 }}>
            <time style={{ fontSize: 10.5, color: 'var(--muted)' }}>{c.last ? clockOf(c.last.created_at) : ''}</time>
            {c.unread > 0 && <span className="badge">{c.unread}</span>}
          </div>
        </button>
      ))}
    </div>
  );
}
