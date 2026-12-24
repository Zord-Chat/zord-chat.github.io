// My Zord's 18+ rule for works shared into a chat or a post. Zord Chat has no
// setting that lifts it.
const plain = (v) => String(v ?? '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
const WORDS = ['hentai', 'erotica', 'porn', 'pornographic', 'nude', 'explicit', 'r18', 'r-18', '+18', '18+', 'adult content', 'adult video', 'boys love', 'girls love', "boys' love", "girls' love", 'shounen ai', 'shoujo ai', 'هنتاي', 'إيروتيكا', 'ايروتيكا', 'إباحي', 'اباحي', 'للبالغين', 'بالغين'].map(plain);
export const isBlocked = (work) => { const t = plain(work?.title); return WORDS.some((w) => t.includes(w)) || /(^|[^a-z0-9])xxx($|[^a-z0-9])/.test(t); };
