// Google Drive: save files into a "Laser SVG Maker" folder, and open pictures or SVG files from Drive.
// Uses Google's own sign-in window (Google Identity Services) and the Google Picker.
// The app asks only for the drive.file permission: it sees the files it made and the files you pick, nothing else.
// The Google client ID and API key come from the server's settings (Cloudflare variables), never from this code.

let cfg = null, token = null, tokenExp = 0, folderId = null;
const FOLDER = 'Laser SVG Maker';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';

export function setDriveConfig(c) { cfg = c && c.clientId ? { clientId: String(c.clientId), apiKey: String(c.apiKey || ''), appId: String(c.appId || '') } : null; }
export const driveReady = () => !!cfg;
export const driveConnected = () => !!token && Date.now() < tokenExp - 60000;

function loadScript(src) {
  return new Promise((res, rej) => {
    const old = document.querySelector(`script[src="${src}"]`);
    if (old) { if (old.dataset.ok) res(); else { old.addEventListener('load', () => res()); old.addEventListener('error', () => rej(new Error('Google could not be reached. Check the internet and try again.'))); } return; }
    const s = document.createElement('script'); s.src = src; s.async = true;
    s.onload = () => { s.dataset.ok = '1'; res(); };
    s.onerror = () => rej(new Error('Google could not be reached. Check the internet and try again.'));
    document.head.append(s);
  });
}

// Opens Google's window the first time; later calls reuse the permission while it lasts (about an hour).
export async function connectDrive() {
  if (!cfg) throw new Error('Google Drive is not set up for this app yet.');
  if (driveConnected()) return token;
  await loadScript('https://accounts.google.com/gsi/client');
  return new Promise((res, rej) => {
    const tc = window.google.accounts.oauth2.initTokenClient({
      client_id: cfg.clientId, scope: SCOPE,
      callback: r => {
        if (r.error) { rej(new Error('Google did not give access to Drive.')); return; }
        token = r.access_token; tokenExp = Date.now() + (r.expires_in || 3600) * 1000; res(token);
      },
      error_callback: e => rej(new Error(e?.type === 'popup_closed' ? 'The Google window was closed before it finished.' : e?.type === 'popup_failed_to_open' ? 'The browser blocked the Google window. Allow pop-ups for this page and try again.' : 'Google sign-in did not finish.')),
    });
    tc.requestAccessToken({ prompt: token ? '' : 'consent' });
  });
}
export function disconnectDrive() {
  if (token && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(token, () => {});
  token = null; tokenExp = 0; folderId = null;
}

async function gfetch(url, opt = {}) {
  const t = await connectDrive();
  const r = await fetch(url, { ...opt, headers: { ...(opt.headers || {}), Authorization: 'Bearer ' + t } });
  if (r.status === 401) { token = null; throw new Error('The Drive permission ran out. Press the button again.'); }
  if (!r.ok) { let m = ''; try { m = (await r.json())?.error?.message || ''; } catch { /* not json */ } throw new Error('Drive said no' + (m ? ': ' + m : '.')); }
  return r;
}

async function folder() {
  if (folderId) return folderId;
  const q = encodeURIComponent(`name='${FOLDER}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  const j = await (await gfetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&spaces=drive`)).json();
  if (j.files?.length) return (folderId = j.files[0].id);
  const c = await (await gfetch('https://www.googleapis.com/drive/v3/files?fields=id', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: FOLDER, mimeType: 'application/vnd.google-apps.folder' }),
  })).json();
  return (folderId = c.id);
}

// files: [{ name, data: string | Blob, type }]. Returns the saved files with their Drive links.
export async function saveToDrive(files) {
  const parent = await folder(), out = [];
  for (const f of files) {
    const b = 'lsm' + Math.random().toString(36).slice(2);
    const meta = { name: f.name, parents: [parent] };
    const body = new Blob([
      `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${f.type || 'application/octet-stream'}\r\n\r\n`,
      f.data, `\r\n--${b}--`,
    ]);
    const r = await gfetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink', {
      method: 'POST', headers: { 'content-type': `multipart/related; boundary=${b}` }, body,
    });
    out.push(await r.json());
  }
  return out;
}

// Shows Google's file picker. Resolves with [{ name, type, blob }] (empty if cancelled).
export async function pickFromDrive({ svgOnly = false } = {}) {
  await connectDrive();
  await loadScript('https://apis.google.com/js/api.js');
  await new Promise((res, rej) => window.gapi.load('picker', { callback: res, onerror: () => rej(new Error('The Google file picker could not load.')) }));
  const P = window.google.picker;
  const types = svgOnly ? 'image/svg+xml' : 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml';
  const mine = new P.DocsView(P.ViewId.DOCS).setMimeTypes(types).setIncludeFolders(true).setMode(P.DocsViewMode.GRID);
  return new Promise((res, rej) => {
    const b = new P.PickerBuilder().addView(mine).addView(new P.DocsUploadView())
      .enableFeature(P.Feature.MULTISELECT_ENABLED).setOAuthToken(token).setTitle('Pick pictures or SVG files')
      .setCallback(async d => {
        if (d.action === P.Action.CANCEL) { res([]); return; }
        if (d.action !== P.Action.PICKED) return;
        try {
          const out = [];
          for (const doc of d.docs.slice(0, 20)) {
            const r = await gfetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(doc.id)}?alt=media`);
            const blob = await r.blob();
            out.push({ name: doc.name || 'drive-file', type: doc.mimeType || blob.type, blob });
          }
          res(out);
        } catch (e) { rej(e); }
      });
    if (cfg.apiKey) b.setDeveloperKey(cfg.apiKey);
    if (cfg.appId) b.setAppId(cfg.appId);
    b.build().setVisible(true);
  });
}
