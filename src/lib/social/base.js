import brand from './brand.json';

// The same pages run in two apps: as the section /social of My Zord, and as
// Zordia, whose page carries data-social-app. This folder,
// components/social and pages/Social.jsx are the same files in both projects.
export const STANDALONE = typeof document !== 'undefined' && 'socialApp' in document.documentElement.dataset;
/** True when the page is served from inside the Android APK. */
export const INAPP = /appassets\.androidplatform\.net/.test(location.host);
/** Zordia's name and address. */
export const APP = { name: brand.name, href: brand.url };
/** My Zord's address, seen from Zordia. */
export const MY_ZORD = STANDALONE ? brand.home : '';
/** What the network is called where the member is reading. */
export const net = (L) => (STANDALONE ? APP.name : L('التواصل', 'Social'));
const BASE = STANDALONE ? '' : '/social';
/** An address inside the social pages, wherever they are running. */
export const at = (path = '') => (BASE + path) || '/';
/** Is the reader on a social page right now? */
export const onSocial = () => STANDALONE || /^\/social(\/|$)/.test(window.location.pathname);
