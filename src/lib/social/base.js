import brand from './brand.json';

// Zordia owns these pages outright: one site, one app, one account system.
export const STANDALONE = true;
/** True when the page is served from inside the Android APK. */
export const INAPP = /appassets\.androidplatform\.net/.test(location.host);
/** Zordia's name and address. */
export const APP = { name: brand.name, href: brand.url };
/** Where a shared title opens: My Zord's catalogue, linked to, never read from. */
export const MY_ZORD = brand.home;
/** What the network is called here. */
export const net = () => APP.name;
const BASE = '';
/** An address inside the social pages, wherever they are running. */
export const at = (path = '') => (BASE + path) || '/';
/** Is the reader on a social page right now? */
export const onSocial = () => STANDALONE || /^\/social(\/|$)/.test(window.location.pathname);
