import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Heart, MessageCircle, Plus, Search, Upload } from 'lucide-react';
import * as videos from '../lib/videos.js';
import { agoOf, viewsOf } from '../lib/format.js';

function Thumb({ video, tall = false }) {
  const [url, setUrl] = useState(null);
  useEffect(() => { videos.playUrl(video.path).then(setUrl); }, [video.path]);
  return (
    <div className={tall ? 'thumb tall' : 'thumb'}>
      {url ? <video src={url} preload="metadata" muted playsInline /> : <span className="thumb-ghost" />}
    </div>
  );
}

function Watch({ video, me, onBack }) {
  const [url, setUrl] = useState(null);
  const [liked, setLiked] = useState(false);
  const [likes, setLikes] = useState(0);
  const [rows, setRows] = useState([]);
  const [draft, setDraft] = useState('');
  const seen = useRef(false);

  useEffect(() => {
    videos.playUrl(video.path).then(setUrl);
    videos.myLike(video.id, me).then(setLiked).catch(() => {});
    videos.likeCount(video.id).then(setLikes).catch(() => {});
    videos.comments(video.id).then(setRows).catch(() => {});
    if (!seen.current) { seen.current = true; videos.bumpView(video.id).catch(() => {}); }
  }, [video.id, video.path, me]);

  async function send(e) {
    e.preventDefault();
    const body = draft.trim();
    if (!body) return;
    setDraft('');
    try {
      const row = await videos.addComment(video.id, me, body);
      setRows((prev) => [row, ...prev]);
    } catch { /* the draft is already cleared */ }
  }

  async function heart() {
    try {
      const next = await videos.toggleLike(video.id, me, liked);
      setLiked(next);
      setLikes((n) => Math.max(0, n + (next ? 1 : -1)));
    } catch { /* ignore */ }
  }

  return (
    <div className="watch">
      <header className="watch-top">
        <button type="button" className="ghost" onClick={onBack} aria-label="رجوع"><ArrowRight size={20} /></button>
        <strong className="ellipsis">{video.title}</strong>
      </header>

      <div className="player">
        {url ? <video src={url} controls playsInline autoPlay poster={undefined} /> : <span className="muted">يجهز…</span>}
      </div>

      <h1 className="watch-title">{video.title}</h1>
      <p className="muted">{viewsOf(video.views)} مشاهدة · {agoOf(video.created_at)}</p>

      <div className="watch-actions">
        <button type="button" className={liked ? 'chip on' : 'chip'} onClick={heart}>
          <Heart size={16} /> {viewsOf(likes)}
        </button>
        <span className="chip"><MessageCircle size={16} /> {rows.length}</span>
        <span className="channel">
          <span className="avatar" style={{ width: 28, height: 28, fontSize: 12 }}>{String(video.profile?.name || '؟').charAt(0)}</span>
          {video.profile?.name || 'قناة'}
        </span>
      </div>

      {video.description && <p className="desc">{video.description}</p>}

      <form className="comment" onSubmit={send}>
        <input className="field" placeholder="أضف تعليقاً" value={draft} onChange={(e) => setDraft(e.target.value)} />
        <button className="primary" type="submit">إرسال</button>
      </form>

      <div className="comments">
        {rows.map((c) => (
          <div key={c.id} className="comment-row">
            <span className="avatar" style={{ width: 28, height: 28, fontSize: 12 }}>{String(c.profile?.name || '؟').charAt(0)}</span>
            <div>
              <strong style={{ fontSize: 12.5 }}>{c.profile?.name || 'مستخدم'}</strong>
              <p style={{ margin: 0 }}>{c.body}</p>
            </div>
          </div>
        ))}
        {!rows.length && <p className="muted">لا تعليقات بعد. كن الأول.</p>}
      </div>
    </div>
  );
}

function UploadSheet({ me, kind, onClose, onDone }) {
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [seconds, setSeconds] = useState(0);

  async function submit(e) {
    e.preventDefault();
    if (!file || !title.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await videos.upload(me, file, {
        kind,
        title: title.trim(),
        description: description.trim(),
        duration: seconds || null,
      });
      onDone();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form className="sheet" onSubmit={submit}>
      <h1>{kind === 'reel' ? 'ريل جديد' : 'فيديو جديد'}</h1>
      <label className="file">
        <Upload size={18} />
        <span>{file ? file.name : 'اختر ملف فيديو'}</span>
        <input type="file" accept="video/*" hidden onChange={(e) => {
          const f = e.target.files?.[0] || null;
          setFile(f);
          if (f) {
            const probe = document.createElement('video');
            probe.preload = 'metadata';
            probe.onloadedmetadata = () => { setSeconds(Math.round(probe.duration || 0)); URL.revokeObjectURL(probe.src); };
            probe.src = URL.createObjectURL(f);
          }
        }} />
      </label>
      <input className="field" placeholder="العنوان" value={title} onChange={(e) => setTitle(e.target.value)} required />
      <textarea className="field" placeholder="وصف (اختياري)" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
      {error && <p className="error">{error}</p>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="primary" type="submit" disabled={busy || !file}>{busy ? 'يرفع…' : 'نشر'}</button>
        <button type="button" className="link" onClick={onClose}>إلغاء</button>
      </div>
    </form>
  );
}

export default function Videos({ me }) {
  const [list, setList] = useState(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(null);
  const [sheet, setSheet] = useState(false);

  const load = useCallback(async () => {
    try { setList(await videos.feed('video')); } catch (e) { setList([]); }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (open) return <Watch video={open} me={me} onBack={() => setOpen(null)} />;
  if (sheet) return <UploadSheet me={me} kind="video" onClose={() => setSheet(false)} onDone={() => { setSheet(false); load(); }} />;

  const shown = (list || []).filter((v) => !query || `${v.title} ${v.description || ''}`.includes(query));

  return (
    <div className="videos">
      <div className="row-top">
        <div className="search">
          <Search size={16} />
          <input className="field" placeholder="ابحث عن فيديو" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <button type="button" className="primary icon" onClick={() => setSheet(true)} aria-label="رفع"><Plus size={18} /></button>
      </div>

      {!list && <p className="muted">يجهز…</p>}
      {list && !shown.length && <div className="card"><h1>لا فيديوهات بعد</h1><p>ارفع أول فيديو بزر + في الأعلى.</p></div>}

      {shown.map((v) => (
        <button key={v.id} type="button" className="video-card" onClick={() => setOpen(v)}>
          <Thumb video={v} />
          <div className="video-meta">
            <strong className="ellipsis">{v.title}</strong>
            <p className="muted">{v.profile?.name || 'قناة'} · {viewsOf(v.views)} مشاهدة · {agoOf(v.created_at)}</p>
          </div>
        </button>
      ))}
    </div>
  );
}
