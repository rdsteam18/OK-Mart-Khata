// OK Mart Khata — shared Firebase config + init (2026-11-13).
// ONE copy of the config; every page imports { auth, db } from here.
// Values are byte-identical to the per-page configs they replace
// (measurementId included — it was present in customers.html + login.html).
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.7.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.7.0/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyAWL9DQhuyah1ntZgUwqFHegWcm_uvKyus",
    authDomain: "ok-mart-khata.firebaseapp.com",
    projectId: "ok-mart-khata",
    storageBucket: "ok-mart-khata.firebasestorage.app",
    messagingSenderId: "334851811921",
    appId: "1:334851811921:web:804863c35baa17dd61a670",
    measurementId: "G-GFM55V38D2"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export default app;

// No-zoom guard — same as OKmart (js/common.js). Blocks pinch / double-tap /
// Ctrl+wheel / Ctrl+plus-minus zoom on every page that imports this shared
// module (all 11 pages). Khata has no map, so no map exemption is needed.
// The guard makes double-loading harmless.
(function () {
  if (window.__khataNoZoom) return;
  window.__khataNoZoom = true;
  var VIEWPORT = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover';
  function enforceViewport() {
    var meta = document.querySelector('meta[name="viewport"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'viewport');
      document.head.appendChild(meta);
    }
    if (meta.getAttribute('content') !== VIEWPORT) meta.setAttribute('content', VIEWPORT);
  }
  enforceViewport();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', enforceViewport);
  }
  var style = document.createElement('style');
  style.textContent = 'html,body{touch-action:pan-x pan-y;overscroll-behavior:none;}';
  document.head.appendChild(style);
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturechange', function (e) { e.preventDefault(); }, { passive: false });
  document.addEventListener('gestureend', function (e) { e.preventDefault(); }, { passive: false });
  document.addEventListener('dblclick', function (e) { e.preventDefault(); }, { passive: false });
  document.addEventListener('touchmove', function (e) {
    if (e.touches && e.touches.length > 1) e.preventDefault();
  }, { passive: false });
  document.addEventListener('wheel', function (e) {
    if (e.ctrlKey) e.preventDefault();
  }, { passive: false });
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === '+' || e.key === '-' || e.key === '0' || e.key === '=')) e.preventDefault();
  });
})();
