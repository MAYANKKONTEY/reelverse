'use client';
import { useState } from 'react';
import { EXTENSION_URL } from '@/lib/client';
import { ago } from './ui';

export default function ConnectPanel({ tokenInfo, onGenerate, token, demo }) {
  const [copied, setCopied] = useState('');
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const copy = (label, v) => navigator.clipboard.writeText(v).then(() => { setCopied(label); setTimeout(() => setCopied(''), 1500); });

  return (
    <div className="glass connect" id="connect">
      <div>
        <h3><span className={`dot ${tokenInfo?.connected ? 'on' : ''}`} /> &nbsp;Connect the extension</h3>
        <ol>
          <li><a href={EXTENSION_URL} target="_blank" rel="noreferrer">Download the extension zip</a> and unzip it.</li>
          <li>Open <span className="mono">chrome://extensions</span>, turn on Developer mode, click <b>Load unpacked</b> and pick the unzipped folder.</li>
          <li>Click the KONTEYcaty cat in your toolbar, paste the <b>site URL</b> and your <b>token</b>.</li>
          <li>Play something for 2+ minutes. It shows up here.</li>
        </ol>
        {tokenInfo?.last_used_at && <div className="muted mono small" style={{ marginTop: 12 }}>Last sync {ago(tokenInfo.last_used_at)}</div>}
      </div>
      <div className="kv">
        <div className="muted small">Site URL</div>
        <div className="copy-row"><code>{origin}</code><button className="btn btn-sm" onClick={() => copy('url', origin)}>{copied === 'url' ? 'Copied' : 'Copy'}</button></div>
        <div className="muted small" style={{ marginTop: 6 }}>Extension token</div>
        {token
          ? <div className="copy-row"><code>{token}</code><button className="btn btn-sm" onClick={() => copy('token', token)}>{copied === 'token' ? 'Copied' : 'Copy'}</button></div>
          : <div className="muted small">{tokenInfo?.connected ? 'A token is active. Generating a new one revokes it.' : 'No token yet.'}</div>}
        <div><button className="btn btn-primary btn-sm" onClick={onGenerate}>{tokenInfo?.connected ? 'Generate new token' : 'Generate token'}</button></div>
        {token && <div className="muted" style={{ fontSize: 12 }}>{demo ? 'Demo token: it does not connect to anything.' : 'Shown once. Paste it into the extension now.'}</div>}
      </div>
    </div>
  );
}
