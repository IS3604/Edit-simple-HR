/**
 * Theme: 'auto' (default) uses the blue night theme from 7 pm to 7 am India time and the
 * light theme during the day. People can pin Light or Dark; the choice is kept in this browser.
 */
export type ThemeChoice = 'auto' | 'light' | 'dark';
export const THEME_KEY = 'es-theme';
export const NIGHT_FROM = 19; // 7 pm
export const NIGHT_TO = 7;    // 7 am

/** Runs before the page paints (inline in <head>) so there is never a flash of the wrong theme. */
export const themeBootScript = `(function(){try{
var c=localStorage.getItem('${THEME_KEY}')||'auto';
var h=Number(new Intl.DateTimeFormat('en-GB',{hour:'numeric',hourCycle:'h23',timeZone:'Asia/Kolkata'}).format(new Date()));
var d=c==='dark'||(c==='auto'&&(h>=${NIGHT_FROM}||h<${NIGHT_TO}));
var r=document.documentElement;r.classList.toggle('dark',d);r.dataset.theme=c;
var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',d?'#0D1525':'#FFFFFF');
}catch(e){}})();`;

export function isNightNow(now = new Date()) {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Kolkata' }).format(now));
  return h >= NIGHT_FROM || h < NIGHT_TO;
}
