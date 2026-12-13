'use client';
import { useCallback, useEffect, useState } from 'react';
import { ago } from './ui';

const STATUS = {
  ok: ['Working', 'free'],
  auth: ['Key rejected', 'warn'],
  rate_limit: ['Hit the rate limit', 'warn'],
  model: ['Model unavailable', 'warn'],
  unavailable: ['Provider down', 'warn'],
  bad_output: ['Bad reply', 'warn'],
  refused: ['Declined', 'warn'],
};

function Provider({ p, active, busy, onAction, call, demo }) {
  const [key, setKey] = useState('');
  const [open, setOpen] = useState(false);
  const [models, setModels] = useState(null);
  const [err, setErr] = useState('');
  const c = p.connection;
  const cooling = c?.cooldown_until && new Date(c.cooldown_until) > new Date();
  const [label, tone] = cooling ? ['Resting after a rate limit', 'warn'] : STATUS[c?.status] || ['Connected', 'free'];

  const act = async (body) => {
    setErr('');
    const res = await onAction({ provider: p.id, ...body });
    if (res?.error) setErr(res.error);
    else if (body.action === 'connect') { setKey(''); setOpen(false); }
    return res;
  };
  const loadModels = async () => {
    if (models) return;
    try { setModels((await call(`/api/ai?models=${p.id}`)).models); } catch (e) { setErr(e.message); }
  };

  return (
    <div className={`provider ${active ? 'active' : ''}`}>
      <div>
        <div className="name">
          {p.name}
          <span className={`badge ${/no free/i.test(p.free) ? 'paid' : 'free'}`}>{/no free/i.test(p.free) ? 'Paid' : 'Free tier'}</span>
          {c && <span className={`badge ${tone}`}>{label}</span>}
          {active && <span className="badge">In use</span>}
        </div>
        <div className="meta">
          {c ? <>Key …{c.key_hint?.replace(/^…/, '')} · model <span className="mono">{c.model}</span>{c.checked_at ? ` · checked ${ago(c.checked_at)}` : ''}</>
            : <>{p.free}. <a href={p.keyUrl} target="_blank" rel="noreferrer">Get a key ↗</a></>}
          {c?.last_error && <div className="muted">{c.last_error}</div>}
        </div>
      </div>
      <div className="acts">
        {!c && <button className="btn btn-sm" onClick={() => setOpen((o) => !o)} aria-expanded={open} disabled={demo}>Connect</button>}
        {c && (
          <>
            <select className="status-select" value={c.model} onFocus={loadModels} onChange={(e) => act({ action: 'model', model: e.target.value })} aria-label={`${p.name} model`} disabled={busy}>
              {[...new Set([c.model, ...(models || [])])].map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            <button className="btn btn-sm" onClick={() => act({ action: 'test' })} disabled={busy}>{busy ? '…' : 'Test'}</button>
            {!active && <button className="btn btn-sm" onClick={() => onAction({ use: p.id })} disabled={busy}>Use</button>}
            <button className="btn btn-ghost btn-sm" onClick={() => act({ action: 'remove' })} disabled={busy} aria-label={`Remove ${p.name} key`}>Remove</button>
          </>
        )}
      </div>
      {open && !c && (
        <form onSubmit={(e) => { e.preventDefault(); act({ action: 'connect', key }); }}>
          <input className="field" type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)}
            placeholder={`Paste your ${p.name} API key (${p.keyHint})`} aria-label={`${p.name} API key`} />
          <button className="btn btn-primary btn-sm" disabled={busy || key.trim().length < 16}>{busy ? 'Checking…' : 'Save & test'}</button>
        </form>
      )}
      {err && <div className="notice err">{err}</div>}
    </div>
  );
}

export default function Ai({ call, demo, recs, onChanged }) {
  const [state, setState] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try { setState(await call('/api/ai')); } catch (e) { setError(e.message); }
  }, [call]);
  useEffect(() => { load(); }, [load]);

  async function setMode(mode) {
    setBusy(mode);
    try {
      await call('/api/prefs', { method: 'PUT', body: { ai_provider: mode } });
      setState((s) => ({ ...s, active: mode }));
      onChanged();
    } catch (e) { setError(e.message); }
    setBusy('');
  }

  async function action({ use, ...body }) {
    if (use) { await setMode(use); return null; }
    setBusy(body.provider);
    try {
      const next = await call('/api/ai', { method: 'POST', body });
      setState(next);
      if (body.action !== 'test') onChanged();
      return next;
    } catch (e) {
      await load();
      return { error: e.message };
    } finally { setBusy(''); }
  }

  const connected = state?.providers.filter((p) => p.connection) || [];
  const effective = state?.active === 'off' ? null
    : state?.active && state.active !== 'auto' ? state.providers.find((p) => p.id === state.active)?.name
      : connected.find((p) => p.connection.status === 'ok')?.name || state?.builtin?.name || null;

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">AI recommendations</div>
          <h1>Bring your own AI</h1>
          <p>Optional. Your picks always come from the local taste engine. A connected AI re-reads your top 30 picks against your profile, re-ranks them (30% of the score), rewrites the reasons and adds notes on your taste. Free tiers work well. If it fails or hits a limit, the local engine carries on alone.</p>
        </div>
      </div>

      {error && <div className="notice err">{error} <button className="link" onClick={() => setError('')}>Dismiss</button></div>}

      <div className="settings">
        <div className="glass settings-card">
          <h3>Status</h3>
          <p className="muted small">
            {!state ? 'Loading…'
              : state.active === 'off' ? 'AI is off. Picks use the local engine only.'
                : effective ? <>Using <b>{effective}</b>{state.active === 'auto' ? ' (automatic: your first working key, then the built-in model if this site has one)' : ''}.</>
                  : 'No AI connected. Picks use the local engine. Connect a free key below to add AI re-ranking.'}
            {recs?.ai?.status === 'used' && ` Last refresh used it, ${ago(recs.generated_at)}.`}
            {recs?.ai?.status === 'error' && ` Last refresh couldn't use it: ${recs.ai.error}`}
          </p>
          <div className="ai-mode" role="group" aria-label="AI mode">
            <button className={`pill ${state?.active === 'auto' ? 'on' : ''}`} aria-pressed={state?.active === 'auto'} onClick={() => setMode('auto')} disabled={!state || demo || Boolean(busy)}>Automatic</button>
            {connected.map((p) => (
              <button key={p.id} className={`pill ${state.active === p.id ? 'on' : ''}`} aria-pressed={state.active === p.id} onClick={() => setMode(p.id)} disabled={demo || Boolean(busy)}>{p.name}</button>
            ))}
            <button className={`pill ${state?.active === 'off' ? 'on' : ''}`} aria-pressed={state?.active === 'off'} onClick={() => setMode('off')} disabled={!state || demo || Boolean(busy)}>Off</button>
          </div>
          {state?.builtin && <div className="muted small">This site also has a built-in model ({state.builtin.model}) that Automatic falls back to.</div>}
        </div>

        {recs?.ai?.status === 'used' && (recs.taste_summary || recs.insights?.length > 0) && (
          <div className="glass settings-card">
            <h3>What the AI noticed</h3>
            {recs.taste_summary && <p>{recs.taste_summary}</p>}
            {recs.insights?.length > 0 && <ul className="notes">{recs.insights.map((n) => <li key={n}>{n}</li>)}</ul>}
            <div className="muted small">{recs.picks.filter((p) => p.ai).length} of your current picks were re-ranked by {recs.ai.name}. They carry an AI tag in their details.</div>
          </div>
        )}

        <div className="glass settings-card">
          <h3>Providers</h3>
          <p className="muted small">Keys are checked with the provider, encrypted (AES-256-GCM) and stored on the server. Your browser and the extension never get them back, only the last 4 characters. Remove a key any time.</p>
          {demo && <div className="notice info">Connecting keys is off in the demo. Sign in to use your own.</div>}
          <div className="providers">
            {state?.providers.map((p) => (
              <Provider key={p.id} p={p} active={state.active === p.id} busy={busy === p.id} onAction={action} call={call} demo={demo} />
            ))}
          </div>
          <div className="muted small">What's sent to the provider: your taste summary (genres, languages, themes, people), your 14 most recent titles with ratings and status, titles you marked “not for me”, and the 30 candidate titles. Never your email, watch times or platform accounts.</div>
        </div>
      </div>
    </>
  );
}
