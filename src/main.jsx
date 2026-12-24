import ReactDOM from 'react-dom/client';
import '@/components/social/social.css';
import './styles/app.css';
import './styles/type.css';
import App from './app/App';

const BASE = import.meta.env.BASE_URL;
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  if (Date.now() - Number(sessionStorage.getItem('zc_reload_at') || 0) < 30000) return;
  sessionStorage.setItem('zc_reload_at', String(Date.now()));
  window.location.reload();
});
if ('serviceWorker' in navigator && import.meta.env.PROD) window.addEventListener('load', () => { navigator.serviceWorker.register(`${BASE}sw.js`).catch(() => {}); });
ReactDOM.createRoot(document.getElementById('root')).render(<App />);
