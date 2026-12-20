// SHA-256 (Base64) of the exact bytes the gateway may serve. The first value is
// the build for this hub. The second is the copy the gateway serves until it is
// switched to the first; remove it after the switch has been confirmed.
const files = {
  "coin": {
    "index.html": ["iQ+1U1ws3Ywj1XvROVRLkuSzW9RTGDfWzhdBITMfZSA=", "zGeB37SoMl04CFKpRjyha4b1lKRCoNC14J3DJRN9Vxk="]
  },
  "tagmaker": {
    "index.html": ["2h1yTnwF4xuT9S399dWONMuMQIXHUY5yNBY/pKU/IXM=", "mTOwixIgHRWb/9fuTJMCFbFulJM//LD42ayM57wEhnM="]
  }
};
const id = document.body.dataset.tool;
const base = 'https://yoshi1012-play.freefreelife2000.chatgpt.site/' + id + '/';
const hidden = new Error('現在非公開です。');

async function source(file) {
  const response = await fetch(base + file, {
    cache:'no-store', credentials:'omit', redirect:'error', signal:AbortSignal.timeout(30000)
  });
  if (response.status === 404) throw hidden;
  if (!response.ok) throw Error();
  const bytes = await response.arrayBuffer();
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  const actual = btoa(String.fromCharCode(...new Uint8Array(hash)));
  if (!Object.hasOwn(files, id) || !files[id][file]?.includes(actual)) throw Error();
  return new TextDecoder().decode(bytes);
}

async function launch() {
  let html = await source('index.html');
  if (id === 'coin') {
    // Keep both historical URLs independent, including explicit index.html.
    const key = "'pococha-rights-v13:'+location.pathname";
    if (!html.includes(key)) throw Error();
    const suffix = location.pathname.endsWith('/index.html') ? 'index.html' : '';
    html = html.replace(key, "'pococha-rights-v13:/pococha-coin-calculator/" + suffix + "'");
  }
  document.open();
  document.write(html);
  document.close();
  // Optional and same-origin even when the tool sets a different base URL.
  import('./visitor-count.js').catch(() => {});
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
}

launch().catch(error => {
  document.querySelector('[role=status]').textContent = error === hidden ? hidden.message :
    '配信状態を確認できません。時間をおいて再読み込みしてください。';
});
