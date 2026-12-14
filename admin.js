'use strict';
const OWNER = 'Yoshi2026s';
const REPO = 'pococha-tools';
const API = `https://api.github.com/repos/${OWNER}/${REPO}`;
const FILE = '/contents/tools.json';
let token = null;
let snapshot = null;
let busy = false;
const message = document.querySelector('#admin-status');
function say(text, error = false) { message.textContent = text; message.classList.toggle('error', error); }
async function api(url, options = {}) {
  const response = await fetch(url, {...options, cache:'no-store', headers:{
    Accept:'application/vnd.github+json', Authorization:`Bearer ${token}`,
    'X-GitHub-Api-Version':'2022-11-28', ...options.headers
  }});
  if (!response.ok) {
    const texts = {401:'認証に失敗しました。トークンと有効期限を確認してください。',403:'権限が不足しています。対象リポジトリのContents: Read and writeを確認してください。',404:'リポジトリまたは設定ファイルにアクセスできません。トークンの対象リポジトリを確認してください。',409:'別の変更が保存されています。最新版を読み直してから再操作してください。',422:'保存できませんでした。GitHubのブランチ保護などの設定を確認してください。',429:'GitHubの制限に達しました。しばらくしてから再操作してください。'};
    throw new Error(texts[response.status] || `GitHubとの通信に失敗しました（${response.status}）。`);
  }
  return response.json();
}
function decode(content) { return new TextDecoder('utf-8', {fatal:true}).decode(Uint8Array.from(atob(content.replace(/\s/g,'')), c => c.charCodeAt(0))); }
function encode(content) { return btoa(Array.from(new TextEncoder().encode(content), b => String.fromCharCode(b)).join('')); }
async function read() {
  const file = await api(`${API}${FILE}?ref=main`);
  const data = JSON.parse(decode(file.content));
  if (!Array.isArray(data.tools) || !data.tools.every(t => typeof t.id === 'string' && typeof t.public === 'boolean' && (!t.ownerOnly || (t.ownerOnly === true && !t.public && /^https:\/\/[a-z0-9-]+\.freefreelife2000\.chatgpt\.site\/$/.test(t.url))))) throw new Error('設定ファイルの形式が正しくありません。GitHubで確認してください。');
  return {sha:file.sha, data};
}
function render() {
  const list = document.querySelector('#admin-list'); list.replaceChildren();
  for (const tool of snapshot.data.tools) {
    const row = document.createElement('div'); row.className = 'admin-row';
    const label = document.createElement('div');
    const title = document.createElement('h3'); title.textContent = `${tool.icon} ${tool.name}`;
    const state = document.createElement('small');
    state.textContent = tool.ownerOnly ? '現在非公開（本人限定）' : tool.public ? '公開中' : 'リンク停止中・配信停止は未確認';
    if (tool.ownerOnly === true) {
      const open = document.createElement('a');
      open.className = 'admin-link';
      open.textContent = '本人限定版を開く';
      open.href = tool.url;
      open.target = '_blank';
      open.rel = 'noopener noreferrer';
      label.append(title, state, open);
      row.append(label);
      list.append(row);
      continue;
    }
    label.append(title, state);
    if (!tool.public) {
      const help = document.createElement('p');
      help.textContent = 'Codexに「' + tool.name + 'を本人限定に移し、旧URLと公開ソースの停止を確認して」と依頼してください。';
      label.append(help);
    }
    const controls = document.createElement('div');
    controls.className = 'listing-controls';
    row.append(label, controls);
    for (const value of [true, false]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'toggle';
      button.textContent = value ? '公開' : tool.public ? '非公開' : '停止待ち';
      button.setAttribute('aria-label', tool.name + 'を一覧で' + button.textContent);
      button.setAttribute('aria-pressed', String(tool.public === value));
      button.disabled = tool.public === value;
      button.addEventListener('click', () => setListing(tool.id, value));
      controls.append(button);
    }
    list.append(row);
  }
}
async function setListing(id, value) {
  if (busy || !token || !snapshot) return;
  if (!snapshot.data.tools.some(t => t.id === id && !t.ownerOnly && t.public !== value)) return;
  if (!value && !confirm('まず一覧のリンクを止めます。直接URLはまだ開けます。続けますか？')) return;
  busy = true; document.querySelectorAll('#dashboard button').forEach(b => b.disabled = true);
  const original = snapshot;
  const changed = structuredClone(original.data);
  const tool = changed.tools.find(t => t.id === id); tool.public = value;
  say(`${tool.name}を保存しています…`);
  try {
    const result = await api(`${API}${FILE}`, {method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify({
      message:`Set ${id} listing to ${tool.public ? 'public' : 'hidden'}`,
      content:encode(JSON.stringify(changed,null,2)+'\n'), sha:original.sha, branch:'main'
    })});
    if (!token) return;
    snapshot = {data:changed, sha:result.content.sha}; render();
    say(tool.name + (value ? 'のリンクを公開しました。' : 'のリンクを止めました。直接URLはまだ開けます。下の案内に従って配信停止を依頼してください。'));
  } catch (error) {
    // A lost response may follow a successful commit. Re-read before allowing another write.
    if (!token) return;
    snapshot = null;
    try { const latest = await read(); if (!token) return; snapshot = latest; render(); say(`${error.message || '通信が切断されました。'} 最新の保存状態を再取得しました。状態を確認してください。`, true); }
    catch { logout(); say('保存結果を確認できませんでした。再認証して最新の状態を確認してください。', true); }
  } finally {busy = false; document.querySelectorAll('#dashboard button').forEach(b => b.disabled = b.getAttribute("aria-pressed") === "true");}
}
function logout() {
  token = null; snapshot = null;
  document.querySelector('#token').value = '';
  document.querySelector('#login-panel').hidden = false;
  document.querySelector('#dashboard').hidden = true;
  document.querySelector('#admin-list').replaceChildren(); say('ログアウトしました。');
}
document.querySelector('#login-form').addEventListener('submit', async event => {
  event.preventDefault(); if (busy) return; busy = true;
  const input = document.querySelector('#token'); token = input.value.trim(); input.value = '';
  document.querySelector('#login').disabled = true; say('GitHubで管理者権限を確認しています…');
  try {
    const user = await api('https://api.github.com/user');
    if (user.login.toLowerCase() !== OWNER.toLowerCase()) throw new Error('管理者専用の画面です。');
    const repo = await api(API);
    if (repo.permissions?.admin !== true) throw new Error('リポジトリの管理者権限を確認できません。');
    const latest = await read(); if (!token) return; snapshot = latest; render();
    document.querySelector('#login-panel').hidden = true;
    document.querySelector('#dashboard').hidden = false;
    say('管理者 Yoshi1012 として認証しました。');
  } catch (error) {logout(); say(error.message || '通信に失敗しました。接続を確認してください。', true);}
  finally {busy = false; document.querySelector('#login').disabled = false;}
});
document.querySelector('#logout').addEventListener('click', logout);
window.addEventListener('pagehide', logout);
