'use client';
import { useCallback, useEffect, useState } from 'react';
import { SERVICES } from '@/lib/services';
import { LANGUAGES, languageName } from '@/lib/engine/vocab';

export const REGIONS = ['IN', 'US', 'GB', 'CA', 'AU', 'DE', 'FR', 'ES', 'IT', 'NL', 'JP', 'KR', 'BR', 'MX', 'SG', 'AE', 'ID', 'PH', 'ZA', 'SE'];

function regionName(code) {
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code); } catch { return code; }
}

function DataPanel({ call, demo, onDeleted }) {
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [confirm, setConfirm] = useState('');
  const [asking, setAsking] = useState(false);

  async function download() {
    setBusy('export');
    setMsg('');
    try {
      const data = await call('/api/account');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `konteycaty-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) { setMsg(e.message); }
    setBusy('');
  }

  async function remove() {
    setBusy('delete');
    setMsg('');
    try {
      await call('/api/account', { method: 'DELETE', body: { confirm } });
      onDeleted();
    } catch (e) { setMsg(e.message); setBusy(''); }
  }

  return (
    <div className="glass settings-card">
      <h3>Your data</h3>
      <p className="muted small">Everything KONTEYcaty stores about you: history, ratings, watch events, likes, your list, settings, AI connections (without keys) and title fixes.</p>
      <div className="settings-actions">
        <button className="btn" onClick={download} disabled={demo || busy === 'export'}>{busy === 'export' ? 'Preparing…' : '⇩ Download my data (JSON)'}</button>
        {!asking && <button className="btn btn-danger" onClick={() => setAsking(true)} disabled={demo}>Delete my account</button>}
      </div>
      {asking && (
        <div className="danger-box">
          <div className="small">This deletes your account and all your data right away. It can't be undone. Type <b className="mono">DELETE</b> to confirm.</div>
          <div className="copy-row">
            <input className="field" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="DELETE" aria-label="Type DELETE to confirm" />
            <button className="btn btn-danger" disabled={confirm !== 'DELETE' || busy === 'delete'} onClick={remove}>{busy === 'delete' ? 'Deleting…' : 'Delete forever'}</button>
            <button className="btn btn-ghost" onClick={() => { setAsking(false); setConfirm(''); }}>Cancel</button>
          </div>
        </div>
      )}
      {demo && <div className="muted small">Not available in the demo.</div>}
      {msg && <div className="notice err">{msg}</div>}
    </div>
  );
}

const TOP_LANGS = ['en', 'hi', 'ja', 'ko', 'es', 'ta', 'te', 'ml', 'kn', 'bn', 'mr', 'pa', 'fr', 'de', 'it', 'pt', 'zh', 'th', 'tr'];

function Exploration({ value, onSave }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  useEffect(() => {
    if (v === value) return undefined;
    const t = setTimeout(() => onSave(v), 500);
    return () => clearTimeout(t);
  }, [v, value, onSave]);
  return (
    <div className="slider">
      <span>Familiar</span>
      <input type="range" min="0" max="100" step="5" value={v} onChange={(e) => setV(Number(e.target.value))} aria-label="Exploration" aria-valuetext={`${v}% exploration`} />
      <span>Adventurous</span>
    </div>
  );
}

export default function Settings({ prefs, onPrefs, demo, call, onDeleted, connect }) {
  const [saved, setSaved] = useState('');
  const save = useCallback(async (patch, what) => {
    if (await onPrefs(patch)) { setSaved(what); setTimeout(() => setSaved(''), 1600); }
  }, [onPrefs]);
  const saveExploration = useCallback((x) => save({ exploration: x }, 'exploration'), [save]);
  if (!prefs) return <div className="skeleton hero-skel" />;
  const toggleService = (id) => save({ services: prefs.services.includes(id) ? prefs.services.filter((s) => s !== id) : [...prefs.services, id] }, 'services');
  const toggleLang = (c) => save({ languages: prefs.languages.includes(c) ? prefs.languages.filter((x) => x !== c) : [...prefs.languages, c].slice(-8) }, 'languages');
  const note = (what) => saved === what && <span className="saved-note">✓ Saved</span>;

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Settings</div>
          <h1>Tune your picks</h1>
          <p>Saved to your account, so the dashboard and the extension use the same settings.</p>
        </div>
      </div>
      <div className="settings">
        <div className="glass settings-card">
          <h3>Languages you watch in {note('languages')}</h3>
          <p className="muted small">Picks lean towards these, on top of what your history already shows. Leave empty to let your history decide. Up to 8.</p>
          <div className="pills">
            {[...new Set([...TOP_LANGS, ...prefs.languages])].map((c) => (
              <button key={c} className={`pill ${prefs.languages.includes(c) ? 'on' : ''}`} aria-pressed={prefs.languages.includes(c)} onClick={() => toggleLang(c)}>{languageName(c)}</button>
            ))}
            <select className="select" value="" aria-label="More languages" onChange={(e) => e.target.value && toggleLang(e.target.value)}>
              <option value="">More…</option>
              {LANGUAGES.filter(([c]) => !TOP_LANGS.includes(c) && !prefs.languages.includes(c)).map(([c, n]) => <option key={c} value={c}>{n}</option>)}
            </select>
          </div>
        </div>

        <div className="glass settings-card">
          <h3>Exploration {note('exploration')}</h3>
          <p className="muted small">How many picks step outside your usual genres. Familiar keeps close to what you love; Adventurous adds more “something new” slots and more variety.</p>
          <Exploration value={prefs.exploration} onSave={saveExploration} />
        </div>

        <div className="glass settings-card">
          <h3>Your streaming services {note('services')}</h3>
          <p className="muted small">
            Tick what you pay for (or watch free). Picks included on them get a badge, and “On my services” filters to just those.
            Availability comes from JustWatch for your country; a title is only marked as on a service when it's listed there.
          </p>
          <div className="svc-grid">
            {SERVICES.map((s) => (
              <label key={s.id} className={`svc ${prefs.services.includes(s.id) ? 'on' : ''}`}>
                <input type="checkbox" checked={prefs.services.includes(s.id)} onChange={() => toggleService(s.id)} />
                {s.name}
              </label>
            ))}
          </div>
          <label className="region-row">
            <span>Country for streaming info {note('region')}</span>
            <select className="select" value={prefs.region} onChange={(e) => save({ region: e.target.value }, 'region')}>
              {[...new Set([prefs.region, ...REGIONS])].map((r) => <option key={r} value={r}>{regionName(r)} ({r})</option>)}
            </select>
          </label>
          {demo && <div className="muted small">In the demo, settings last until you reload and there's no live streaming data.</div>}
        </div>

        {connect}

        <DataPanel call={call} demo={demo} onDeleted={onDeleted} />
      </div>
    </>
  );
}
