import { useSyncExternalStore } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useLang } from '@/lib/i18n';
import { toasts } from './use-toast';

export function Toaster() {
  const { dir } = useLang();
  const list = useSyncExternalStore(toasts.watch, toasts.now);
  return (
    <div dir={dir} role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-0 z-[95] flex flex-col items-center gap-2 px-3" style={{ paddingTop: 'calc(var(--safe-top) + 10px)' }}>
      <AnimatePresence>
        {list.map((t) => (
          <motion.div key={t.id} layout initial={{ opacity: 0, y: -18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.18 }}
            onClick={() => toasts.drop(t.id)} className="pointer-events-auto flex min-h-[52px] w-full max-w-[420px] items-center gap-3 rounded-2xl border border-white/[0.12] bg-sheet py-1.5 pe-2 ps-5 text-white shadow-lg">
            <span className="min-w-0 flex-1 py-1.5"><b dir="auto" className="block text-start text-[14px]">{t.title}</b>{t.description && <span dir="auto" className="block truncate text-start text-[13px] text-white/80">{t.description}</span>}</span>
            {t.action}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
