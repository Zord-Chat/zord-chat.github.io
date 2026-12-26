import { useCallback, useEffect, useRef, useState } from 'react';
import { Heart, MessageCircle, Plus } from 'lucide-react';
import * as videos from '../lib/videos.js';
import { viewsOf } from '../lib/format.js';

function Reel({ video, me }) {
  const [url, setUrl] = useState(null);
  const [liked, setLiked] = useState(false);
  const [likes, setLikes] = useState(0);
  const seen = useRef(false);
  const ref = useRef(null);

  useEffect(() => {
    videos.playUrl(video.path).then(setUrl);
    videos.myLike(video.id, me).then(setLiked).catch(() => {});
    videos.likeCount(video.id).then(setLikes).catch(() => {});
  }, [video.id, video.path, me]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !url) return undefined;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          el.play().catch(() => {});
          if (!seen.current) { seen.current = true; videos.bumpView(video.id).catch(() => {}); }
        } else {
          el.pause();
        }
      }
    }, { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, [url, video.id]);

  async function heart() {
    try {
      const next = await videos.toggleLike(video.id, me, liked);
      setLiked(next);
      setLikes((n) => Math.max(0, n + (next ? 1 : -1)));
    } catch { /* ignore */ }
  }

  return (
    <section className="reel">
      {url
        ? <video ref={ref} src={url} playsInline muted loop preload="metadata" />
        : <span className="muted">يجهز…</span>}
      <div className="reel-side">
        <button type="button" className={liked ? 'reel-btn on' : 'reel-btn'} onClick={heart}><Heart size={20} /><span>{viewsOf(likes)}</span></button>
        <button type="button" className="reel-btn"><MessageCircle size={20} /><span>{viewsOf(video.views)}</span></button>
      </div>
      <div className="reel-caption">
        <strong>{video.profile?.name || 'قناة'}</strong>
        <p>{video.title}</p>
      </div>
    </section>
  );
}

export default function Reels({ me }) {
  const [list, setList] = useState(null);
  const [sheet, setSheet] = useState(false);
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { setList(await videos.feed('reel')); } catch { setList([]); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function publish(e) {
    e.preventDefault();
    if (!file || !title.trim()) return;
    setBusy(true);
    try {
      await videos.upload(me, file, { kind: 'reel', title: title.trim(), description: '' });
      setSheet(false); setFile(null); setTitle(''); await load();
    } catch { /* the sheet stays open */ }
    setBusy(false);
  }

  if (sheet) {
    return (
      <form className="sheet" onSubmit={publish}>
        <h1>ريل جديد</h1>
        <label className="file">
          <Plus size={18} />
          <span>{file ? file.name : 'اختر مقطعاً'}</span>
          <input type="file" accept="video/*" hidden onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </label>
        <input className="field" placeholder="العنوان" value={title} onChange={(e) => setTitle(e.target.value)} required />
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="primary" type="submit" disabled={busy || !file}>{busy ? 'ينشر…' : 'نشر'}</button>
          <button type="button" className="link" onClick={() => setSheet(false)}>إلغاء</button>
        </div>
      </form>
    );
  }

  return (
    <div className="reels">
      <button type="button" className="reel-add" onClick={() => setSheet(true)} aria-label="ريل جديد"><Plus size={18} /></button>
      {list && !list.length && <div className="card" style={{ margin: 16 }}><h1>لا ريلز بعد</h1><p>اضغط + لتنشر أول ريل.</p></div>}
      {(list || []).map((v) => <Reel key={v.id} video={v} me={me} />)}
    </div>
  );
}
