let next = 0;
const subs = new Set();
let shown = [];
const set = (list) => { shown = list; subs.forEach((f) => f()); };
export const toasts = { watch: (f) => { subs.add(f); return () => subs.delete(f); }, now: () => shown, drop: (id) => set(shown.filter((t) => t.id !== id)) };
export function toast(item) {
  const id = ++next;
  set([...shown.slice(-1), { id, ...item }]);
  setTimeout(() => toasts.drop(id), item.action ? 6000 : 3200);
}
