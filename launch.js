const files = {
  "railway": {
    "firebase-config.js": "ZJJuqjZay7oW5Gz2z7YHKP5XykKDpuZKWaI1fYfCigs=",
    "index.html": "2wjWXeRhUYz1hvd9TYmc98bWCdnKoeFatMbZ0cy6gbs=",
    "online.js": "dw7drtz2zb9941/LDYTzW5LrnbXLr6L/6pFFpvowF2I="
  },
  "wars": {
    "battlefield.css": "Iv2hGWDAG42JRx7WJXg/l42eshtCbbiuDbP2QMrZCIk=",
    "coastal-scenario.js": "iDl/NA3d0DZX06/Jc7GdBdEowi/ubXoGnY914AZWchc=",
    "combat-audio.js": "hdSTx+1RwAk+Xobi7LSJlAQ0V5Q2CLmHcorzisDCw54=",
    "combat-cinematic.css": "GVOMt5ufXhAX5kPN2Qa3pJeysP2rHxnaBihGBjssbQw=",
    "combat-fx.css": "j5lVa96nc6qXcbbKXlIxhciMAYf8iKNWLqpKnrRmMiY=",
    "combat.css": "E54THXuW53dKDVeFjM9mqA9ZOyV3gFh45/HYo+PtYdw=",
    "combat.js": "2Lecrwj3pOyrHj3Z6eHgS3aparXq7CXdn4u9OMdnR9M=",
    "crossing-save.js": "7T+H6YZINbJ6jCK6EaureS2PN3pyqISDHG4WArnmu8U=",
    "game.js": "m4D5dCYdECRJon9iDIAsOSZeoPcboQ4MyHqiL+pTk8M=",
    "index.html": "IVC67LzWSy6lbGQI/9zUoAhwvzsNKQPrnNXa+lui0Y8=",
    "map-art.js": "GLwOQfYPhjFXa8s1vEmntKOlUmGOWZXfJL2uEL7D8Xs=",
    "map-dialogue.js": "/YKbcgOH5QnfksvLPzFR4/lW/QzrLPmacOblyHt5c2g=",
    "map-generator.js": "jqtMNPmguwPyMO0VQdNNKExN0qEvZQnC3TuhpadC4Z8=",
    "map-worker.js": "QrxRO65LjB2R70c6G3l8y/V3vvFkNapbyyhUMzZ7zmc=",
    "music.js": "VYR4aRSZbXFTpKyGuqpMeXHmInXbfWWfm8+leD3mQ/Y=",
    "orientation.js": "ZmkvssQ0OtCI42veSFGcs8QjKDy9Peacw+oMFfzIbds=",
    "presentation.css": "ln7l5P+PVgYPmJ9DH2jAMi7TIF72ILqHV2++udMYAas=",
    "rules.js": "ZZ+nc62h+SInYJxzjhagCIuxTUHd/Begz87pKmo8YP4=",
    "scene-art.js": "/ArLB97ZA4aFBgPPdykqOVI1P9K+qaMhER6Z5M//cbw=",
    "scene-worker.js": "Sq1jZgphUZmtSvY5sbl9CT7/i+z8grYuiytB6pax4RQ=",
    "style.css": "f+IEmGf5yrgYSpGM9IhKXoasqzYzavjGu+aCHder8NQ=",
    "unit-art.js": "/vHUbZXT0QkkJon9okxeUcuL/mIcHJurniPEw8eQ4I8=",
    "unit-combat-effects.css": "KxFNGugKkQJVkurU0IwXjWWsNsYLrugCNvWRqAFu4xo=",
    "unit-combat-effects.js": "jgtqkOeZlA2Xk7HAEuQQdbcvppDct1Wf91lr2gXo2LM="
  }
};
const id = document.body.dataset.tool;
const base = 'https://yoshi1012-play.freefreelife2000.chatgpt.site/' + id + '/';
const hidden = new Error('現在非公開です。');

// Cached launchers and origins may update at different times. Accept only the
// previous verified document for the same game. No scripts or styles are exempt.
const previousHome = {
  railway: 's5kpvl8uw8UJPFdGqSuWqiL1ETfedGU6aSXpZqvlZCs=',
  wars: 'nX0PEYyp7GFAZHOADgwPYl9bQKhCexwcYkRj4lJ1Hnk='
};

async function source(file) {
  const response = await fetch(base + file, {
    cache:'no-store', credentials:'omit', redirect:'error', signal:AbortSignal.timeout(30000)
  });
  if (response.status === 404) throw hidden;
  if (!response.ok) throw Error();
  const bytes = await response.arrayBuffer();
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  const actual = btoa(String.fromCharCode(...new Uint8Array(hash)));
  if (actual !== files[id]?.[file] &&
      !(file === 'index.html' && actual === previousHome[id])) throw Error();
  return new TextDecoder().decode(bytes);
}

function scriptURL(code) {
  return URL.createObjectURL(new Blob([code], {type:'text/javascript'}));
}

// Workers must run on the same origin. Bundle each pinned worker with its art library.
async function artLibrary(kind) {
  const file = kind + '-art.js';
  const [art,worker] = await Promise.all([source(file),source(kind + '-worker.js')]);
  const url = scriptURL(art + '\n' + worker.replace(/importScripts\([^)]+\);/, ''));
  const local = art.replace(/new Worker\('[^']+'\)/, () => 'new Worker(' + JSON.stringify(url) + ')');
  if (local === art) throw Error();
  return [file, scriptURL(local)];
}

const line = document.querySelector('[role=status]');
// Say that a slow answer is still being waited for. The limits above end the wait.
const slow = setTimeout(() => { line.textContent = '通信に時間がかかっています。このままお待ちください…'; }, 8000);

async function launch() {
  let html = await source('index.html');
  if (id === 'wars' || id === 'railway') {
    // Change the navigation target only after source() has verified the original bytes.
    html = html.replace('<a class="tools-home" href="https://yoshi2026s.github.io/pococha-tools/"',
                        '<a class="tools-home" href="https://yoshi2027s.github.io/"');
    const blobs = new Map(id === 'wars' ? await Promise.all(['map','scene'].map(artLibrary)) : []);
    html = html.replace(/<head>/i, '<head><base href="' + base + '">');
    html = html.replace(/\b(src|href)="(?:\.\/)?([\w.-]+\.(?:js|css))(?:\?[^"]*)?"/g,
      (match, attr, file) => {
        if (blobs.has(file)) return attr + '="' + blobs.get(file) + '"';
        if (!files[id][file]) throw Error();
        return match + ' crossorigin="anonymous" integrity="sha256-' + files[id][file] + '"';
      });
  }
  // WebKit can size the grid button for one line before the description wraps.
  // Apply the portrait adjustment only to the verified game document.
  if (id === 'wars') {
    html = html.replace(/<\/head>/i, `<style media="screen">
      #title-screen .title-actions, #new-match-dialog .level-choices {
        display:flex; flex-direction:column; flex:none;
      }
      #title-screen .title-button:not(.minor), #new-match-dialog .level-choices button {
        display:block; line-height:1.4; overflow-wrap:anywhere;
      }
      #title-screen .title-button small, #new-match-dialog .level-choices small {
        display:block; margin-top:2px;
      }
    </style></head>`);
  }
  // Some verified pages place the title in the body. Anchor to the head instead.
  const end = html.search(/<\/head>|<body\b/i);
  if (end >= 0 && html.slice(0,end).includes('<meta charset')) {
    const links = Array.from(document.querySelectorAll('link[data-home]'), node => node.outerHTML).join('');
    if (links) html = html.slice(0,end)
      .replace(/<link\b[^>]*\brel=["'](?:icon|apple-touch-icon|manifest)["'][^>]*>/gi, '')
      .replace(/<meta charset[^>]*>/i, meta => meta + links) + html.slice(end);
  }
  clearTimeout(slow);
  document.open();
  document.write(html);
  document.close();
  window.yoshiPortrait?.();
  // Optional and same-origin even when the tool sets a different base URL.
  import('./visitor-count.js').catch(() => {});
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
}

launch().catch(error => {
  clearTimeout(slow);
  line.textContent = error === hidden ? hidden.message :
    '配信状態を確認できません。時間をおいて、もう一度開いてください。';
  // Opened from the Home Screen there is no reload button, so offer one here.
  const again = document.querySelector('button[hidden]');
  if (again && error !== hidden) again.hidden = false;
});
