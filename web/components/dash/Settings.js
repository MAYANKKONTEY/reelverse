'use client';
import { useState } from 'react';
import { SERVICES } from '@/lib/services';
import ConnectPanel from './ConnectPanel';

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
      <p className="muted small">Everything KONTEYcaty stores about you: history, watch events, likes, your list and title fixes.</p>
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

export default function Settings({ services, onServices, region, onRegion, demo, call, onDeleted, connect }) {
  const toggle = (id) => onServices(services.includes(id) ? services.filter((s) => s !== id) : [...services, id]);
  return (
    <div className="settings">
      <div className="glass settings-card">
        <h3>Your streaming services</h3>
        <p className="muted small">
          Tick what you pay for (or watch free). Picks you can stream on them get a highlighted badge, and
          “On my services” filters to just those.
        </p>
        <div className="svc-grid">
          {SERVICES.map((s) => (
            <label key={s.id} className={`svc ${services.includes(s.id) ? 'on' : ''}`}>
              <input type="checkbox" checked={services.includes(s.id)} onChange={() => toggle(s.id)} />
              {s.name}
            </label>
          ))}
        </div>
        <label className="region-row">
          <span>Country for streaming info</span>
          <select className="select" value={region} onChange={(e) => onRegion(e.target.value)}>
            {[...new Set([region, ...REGIONS])].map((r) => <option key={r} value={r}>{regionName(r)} ({r})</option>)}
          </select>
        </label>
        {demo && <div className="muted small">In the demo there's no live streaming data, so badges don't show. Sign in to see them.</div>}
        <div className="muted small">Saved in this browser.</div>
      </div>

      {connect}

      <DataPanel call={call} demo={demo} onDeleted={onDeleted} />
    </div>
  );
}
