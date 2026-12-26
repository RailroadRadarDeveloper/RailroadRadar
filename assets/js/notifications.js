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
  var loadMore = document.getElementById('rr-notifications-load-more');
  if (!list || typeof firebase === 'undefined') return;
  if (!firebase.apps.length) firebase.initializeApp(cfg);
  var auth = firebase.auth(), db = firebase.firestore(), activeUid = null;
  var currentDocs = [], lastDoc = null, loading = false, hasMore = false;
  var readIds = Object.create(null), PAGE_SIZE = 25, MAX_LOADED = 250;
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
  function notifyPopupSize() {
    if (window.parent === window) return;
    try { window.parent.postMessage({ type: 'rr-notifications-size', empty: !list.querySelector('.rr-notification-card') }, location.origin); } catch (_) {}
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
    loadMore.hidden = true;
    notifyPopupSize();
  }
  function isUnread(doc) {
    var data = doc.data() || {};
    return !readIds[doc.id] && data.readAt == null;
  }
  function syncHeaderUnread() {
    var unread = currentDocs.some(isUnread);
    var button = document.getElementById('rr-notifications-button');
    var img = button && button.querySelector('img');
    if (img) img.src = unread ? 'https://i.postimg.cc/90C21zHb/My-Trips.png' : 'https://i.postimg.cc/zGVrx96c/My-Trips.png';
    if (button) {
      button.title = unread ? 'Notifications — unread' : 'Notifications';
      button.setAttribute('aria-label', unread ? 'Notifications, unread' : 'Notifications');
      button.setAttribute('data-unread', unread ? 'true' : 'false');
    }
    try { if (activeUid) localStorage.setItem('rr_notifications_unread_' + activeUid, unread ? '1' : '0'); } catch (_) {}
  }
  function renderDoc(doc) {
    var data = doc.data() || {}, unread = isUnread(doc);
    var card = node('article', 'rr-notification-card' + (unread ? ' is-unread' : ''));
    var dot = node('span', 'rr-notification-dot' + (unread ? '' : ' is-read'));
    dot.setAttribute('aria-hidden', 'true');
    var avatar = node('div', 'rr-notification-avatar');
    if (data.actorPhotoURL && /^https:\/\//i.test(data.actorPhotoURL)) {
      var photo = node('img', '', '');
      photo.src = data.actorPhotoURL;
      photo.alt = '';
      photo.referrerPolicy = 'no-referrer';
      photo.onerror = function () { avatar.textContent = (data.actorLabel || 'S').charAt(0).toUpperCase(); };
      avatar.appendChild(photo);
    } else {
      avatar.textContent = (data.actorLabel || 'S').charAt(0).toUpperCase();
    }
    var copy = node('div', 'rr-notification-copy');
    copy.appendChild(node('p', 'rr-notification-title', (data.actorLabel || 'Someone') + ' appreciated your report'));
    copy.appendChild(node('p', 'rr-notification-detail', data.reportLabel || 'Equipment report'));
    copy.appendChild(node('p', 'rr-notification-time', dateText(data.createdAt)));
    card.appendChild(avatar);
    card.appendChild(dot);
    card.appendChild(copy);
    if (unread) {
      var read = node('button', 'rr-notification-read', 'Mark read');
      read.type = 'button';
      read.addEventListener('click', async function () {
        read.disabled = true;
        try {
          await doc.ref.update({ readAt: firebase.firestore.FieldValue.serverTimestamp() });
          readIds[doc.id] = true;
          card.classList.remove('is-unread');
          dot.classList.add('is-read');
          read.remove();
          syncHeaderUnread();
          markAll.hidden = !currentDocs.some(isUnread);
        } catch (e) {
          read.disabled = false;
          console.warn('[notifications] mark read failed', e);
        }
      });
      card.appendChild(read);
    }
    list.appendChild(card);
    notifyPopupSize();
  }
  async function loadPage(reset) {
    if (!activeUid || loading) return;
    loading = true;
    loadMore.disabled = true;
    if (reset) {
      currentDocs = [];
      lastDoc = null;
      hasMore = false;
      readIds = Object.create(null);
      list.textContent = '';
      markAll.hidden = true;
      loadMore.hidden = true;
    }
    try {
      var query = db.collection('userNotifications').doc(activeUid).collection('items')
        .orderBy('createdAt', 'desc').limit(PAGE_SIZE);
      if (lastDoc) query = query.startAfter(lastDoc);
      var snap = await query.get();
      var docs = snap.docs || [];
      if (reset && !docs.length) {
        showMessage('You’re all caught up.');
      } else {
        docs.forEach(function (doc) {
          currentDocs.push(doc);
          renderDoc(doc);
        });
      }
      if (docs.length) lastDoc = docs[docs.length - 1];
      hasMore = docs.length === PAGE_SIZE && currentDocs.length < MAX_LOADED;
      loadMore.hidden = !hasMore;
      markAll.hidden = !currentDocs.some(isUnread);
      syncHeaderUnread();
      notifyPopupSize();
    } catch (e) {
      console.error('[notifications] inbox load failed', e);
      if (reset) showMessage('Notifications could not be loaded. Please try again.');
    } finally {
      loading = false;
      loadMore.disabled = false;
    }
  }
  auth.onAuthStateChanged(function (user) {
    activeUid = user ? user.uid : null;
    currentDocs = [];
    lastDoc = null;
    if (!user) {
      showMessage('Sign in to see your notifications.', true);
      return;
    }
    loadPage(true);
  });
  loadMore.addEventListener('click', function () { loadPage(false); });
  markAll.addEventListener('click', async function () {
    if (!activeUid) return;
    var unread = currentDocs.filter(isUnread);
    if (!unread.length) return;
    markAll.disabled = true;
    try {
      var batch = db.batch();
      unread.forEach(function (doc) {
        batch.update(doc.ref, { readAt: firebase.firestore.FieldValue.serverTimestamp() });
        readIds[doc.id] = true;
      });
      await batch.commit();
      list.textContent = '';
      currentDocs.forEach(renderDoc);
      syncHeaderUnread();
      markAll.hidden = true;
    } catch (e) {
      unread.forEach(function (doc) { delete readIds[doc.id]; });
      console.warn('[notifications] mark all read failed', e);
    } finally {
      markAll.disabled = false;
    }
  });
})();