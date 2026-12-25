(function (global) {
  'use strict';

  var CHANNEL_NAME = 'church-bible-projector';
  var STORAGE_KEY = 'church-bible-sync-msg';

  function createSyncChannel(role, onMessage) {
    var seenIds = {};
    var seenOrder = [];
    var targetWindows = Object.create(null);
    var bc = null;

    function rememberId(id) {
      if (!id) return false;
      if (seenIds[id]) return true;
      seenIds[id] = true;
      seenOrder.push(id);
      if (seenOrder.length > 100) {
        var old = seenOrder.shift();
        delete seenIds[old];
      }
      return false;
    }

    function handleIncoming(raw) {
      if (!raw || typeof raw !== 'object') return;
      if (raw.__channel !== CHANNEL_NAME) return;
      if (raw.sender === role) return;
      if (rememberId(raw.msgId)) return;
      if (typeof onMessage === 'function') {
        onMessage(raw.payload, raw);
      }
    }

    // 1. Direct postMessage (works reliably across file:// windows)
    function onWindowMessage(evt) {
      handleIncoming(evt.data);
    }
    global.addEventListener('message', onWindowMessage);

    // 2. BroadcastChannel (works in modern Chrome/Edge)
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel(CHANNEL_NAME);
        bc.onmessage = function (evt) {
          handleIncoming(evt.data);
        };
      }
    } catch (e) {
      bc = null;
    }

    // 3. localStorage event fallback
    function onStorage(evt) {
      if (evt.key !== STORAGE_KEY || !evt.newValue) return;
      try {
        var parsed = JSON.parse(evt.newValue);
        handleIncoming(parsed);
      } catch (e) {
        // Ignore invalid JSON
      }
    }
    try {
      global.addEventListener('storage', onStorage);
    } catch (e) {
      // Ignore
    }

    function send(payload) {
      var msgId = role + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
      var envelope = {
        __channel: CHANNEL_NAME,
        msgId: msgId,
        sender: role,
        ts: Date.now(),
        payload: payload
      };
      rememberId(msgId);

      // Direct window references (operator -> child windows)
      var winKeys = Object.keys(targetWindows);
      for (var i = 0; i < winKeys.length; i++) {
        var wk = winKeys[i];
        var w = targetWindows[wk];
        try {
          if (!w || w.closed) {
            delete targetWindows[wk];
            continue;
          }
          w.postMessage(envelope, '*');
        } catch (e) {
          // Ignore
        }
      }

      // Opener reference (child windows -> operator)
      try {
        if (role !== 'operator' && global.opener && !global.opener.closed) {
          global.opener.postMessage(envelope, '*');
        }
      } catch (e) {
        // Ignore
      }

      // BroadcastChannel
      try {
        if (bc) {
          bc.postMessage(envelope);
        }
      } catch (e) {
        // Ignore
      }

      // localStorage fallback (only for compact payloads without huge base64 images)
      try {
        var serialized = JSON.stringify(envelope);
        if (serialized.length < 4000000) {
          localStorage.setItem(STORAGE_KEY, serialized);
        }
      } catch (e) {
        // Ignore quota errors
      }
    }

    function addTargetWindow(key, win) {
      if (!key) return;
      if (win) {
        targetWindows[key] = win;
      } else {
        delete targetWindows[key];
      }
    }

    function removeTargetWindow(key) {
      if (!key) return;
      delete targetWindows[key];
    }

    function setTargetWindow(win) {
      addTargetWindow('projector', win);
    }

    function destroy() {
      global.removeEventListener('message', onWindowMessage);
      try { global.removeEventListener('storage', onStorage); } catch (e) {}
      if (bc) {
        try { bc.close(); } catch (e) {}
      }
    }

    return {
      send: send,
      setTargetWindow: setTargetWindow,
      addTargetWindow: addTargetWindow,
      removeTargetWindow: removeTargetWindow,
      destroy: destroy
    };
  }

  if (global) {
    global.BibleApp = global.BibleApp || {};
    global.BibleApp.SyncChannel = {
      create: createSyncChannel,
      CHANNEL_NAME: CHANNEL_NAME
    };
  }
})(typeof window !== 'undefined' ? window : null);
