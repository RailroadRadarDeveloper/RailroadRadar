(function () {
  'use strict';
  var cfg = {
    apiKey: 'AIzaSyBCXgIwkKHBrNfs4-0T0L9LQNb6GP-37Qs',
    authDomain: 'railroadradar-accounts.firebaseapp.com',
    projectId: 'railroadradar-accounts',
    storageBucket: 'railroadradar-accounts.firebasestorage.app',
    messagingSenderId: '896370923309',
    appId: '1:896370923309:web:594b0a20d3b1c6822e65a4'
  };
  var list = document.getElementById('rr-notifications-list');
  var markAll = document.getElementById('rr-notifications-mark-all');
  if (!list || typeof firebase === 'undefined') return;
  if (!firebase.apps.length) firebase.initializeApp(cfg);
  var auth = firebase.auth(), db = firebase.firestore(), activeUid = null, unsubscribe = null, currentDocs = [];
  function node(tag, cls, value) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (value != null) el.textContent = String(value);
    return el;
  }
  function dateText(value) {
    try {
      if (!value) return '';
      var d = value.toDate ? value.toDate() : new Date(value);
      return d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
    } catch (_) { return ''; }
  }
  function showMessage(message, signIn) {
    list.textContent = '';
    var box = node('div', 'rr-notifications-message', message);
    if (signIn) {
      var a = node('a', 'rr-notifications-signin', 'Sign in on the Live Map');
      a.href = '/map/';
      box.appendChild(document.createElement('br'));
      box.appendChild(a);
    }
    list.appendChild(box);
    markAll.hidden = true;
  }
  function render(snap) {
    currentDocs = snap.docs || [];
    list.textContent = '';
    var unread = currentDocs.filter(function (d) { return (d.data() || {}).readAt == null; });
    markAll.hidden = unread.length === 0;
    if (!currentDocs.length) { showMessage('You’re all caught up. New report appreciations will appear here.'); return; }
    currentDocs.forEach(function (doc) {
      var data = doc.data() || {}, isUnread = data.readAt == null;
      var card = node('article', 'rr-notification-card' + (isUnread ? ' is-unread' : ''));
      var dot = node('span', 'rr-notification-dot' + (isUnread ? '' : ' is-read'));
      dot.setAttribute('aria-hidden', 'true');
      var copy = node('div', 'rr-notification-copy');
      var title = node('p', 'rr-notification-title', (data.actorLabel || 'Someone') + ' appreciated your report');
      var detail = node('p', 'rr-notification-detail', data.reportLabel || 'Equipment report');
      var when = node('p', 'rr-notification-time', dateText(data.createdAt));
      copy.appendChild(title); copy.appendChild(detail); copy.appendChild(when);
      card.appendChild(dot); card.appendChild(copy);
      if (isUnread) {
        var read = node('button', 'rr-notification-read', 'Mark read');
        read.type = 'button';
        read.addEventListener('click', async function () {
          read.disabled = true;
          try { await doc.ref.update({ readAt: firebase.firestore.FieldValue.serverTimestamp() }); }
          catch (e) { read.disabled = false; console.warn('[notifications] mark read failed', e); }
        });
        card.appendChild(read);
      }
      list.appendChild(card);
    });
  }
  auth.onAuthStateChanged(function (user) {
    if (unsubscribe) { unsubscribe(); unsubscribe = null; }
    activeUid = user ? user.uid : null;
    if (!user) { showMessage('Sign in to see your notifications.', true); return; }
    unsubscribe = db.collection('userNotifications').doc(user.uid).collection('items')
      .orderBy('createdAt', 'desc').limit(100)
      .onSnapshot(render, function (err) {
        console.error('[notifications] inbox load failed', err);
        showMessage('Notifications could not be loaded. Please try again.');
      });
  });
  markAll.addEventListener('click', async function () {
    if (!activeUid) return;
    var unread = currentDocs.filter(function (d) { return (d.data() || {}).readAt == null; });
    if (!unread.length) return;
    markAll.disabled = true;
    try {
      var batch = db.batch();
      unread.forEach(function (d) { batch.update(d.ref, { readAt: firebase.firestore.FieldValue.serverTimestamp() }); });
      await batch.commit();
    } catch (e) {
      console.warn('[notifications] mark all read failed', e);
    } finally { markAll.disabled = false; }
  });
})();