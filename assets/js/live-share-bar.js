/* Live location sharing was removed. This file stays so existing script tags do not 404.
   It does not request location or read or write Firestore. */
(function () {
  'use strict';
  window.__rrLiveBar = true;
  try { document.documentElement.style.setProperty('--rr-live-bar-h', '0px'); } catch (_) {}
})();
