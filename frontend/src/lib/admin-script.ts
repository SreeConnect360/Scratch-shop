/**
 * Sends the admin address to the panel, before anything is drawn. It runs in the page because Netlify hands
 * out the same stored shop pages at every address, without asking the server.
 */
export const ADMIN_ADDRESS_SCRIPT = `(function (l) {
  if (l.hostname.indexOf("admin") !== 0 || /^\\/admin(\\/|$)/.test(l.pathname)) return;
  l.replace(l.pathname === "/" ? "/admin" : "https://reevibes.com" + l.pathname + l.search);
})(window.location);`;
