'use client';
import { useState } from 'react';
import { EXTENSION_URL } from '@/lib/client';
import { ago } from './ui';

export default function ConnectPanel({ tokenInfo, onGenerate, token, demo }) {
  const [copied, setCopied] = useState('');
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const copy = async (label, v, e) => {
    const code = e.currentTarget.parentElement.querySelector('code');
    try {
      await navigator.clipboard.writeText(v);
      setCopied(label);
    } catch {
      // Clipboard blocked (or the site isn't on https): select the text so Ctrl+C / ⌘C works.
      window.getSelection().selectAllChildren(code);
      setCopied(`${label}:select`);
    }
    setTimeout(() => setCopied(''), 2500);
  };
  const copyLabel = (label) => (copied === label ? 'Copied' : copied === `${label}:select` ? 'Selected, press Ctrl+C' : 'Copy');

  return (
    <div className="glass connect" id="connect">
      <div>
        <h3><span className={`dot ${tokenInfo?.connected ? 'on' : ''}`} /> Connect the extension</h3>
        <ol>
          <li><a href={EXTENSION_URL} download>Download the extension zip</a> and unzip it.</li>
          <li>Open <span className="mono">chrome://extensions</span>, turn on Developer mode, click <b>Load unpacked</b> and pick the unzipped folder.</li>
          <li>Click the KONTEYcaty cat in your toolbar, paste the <b>site URL</b> and your <b>token</b>.</li>
          <li>Play something for 2+ minutes. It shows up here.</li>
        </ol>
        {tokenInfo?.last_used_at && <div className="muted mono small gap-top">Last sync {ago(tokenInfo.last_used_at)}</div>}
      </div>
      <div className="kv">
        <div className="muted small">Site URL</div>
        <div className="copy-row"><code>{origin}</code><button className="btn btn-sm" onClick={(e) => copy('url', origin, e)}>{copyLabel('url')}</button></div>
        <div className="muted small gap-top-sm">Extension token</div>
        {token
          ? <div className="copy-row"><code>{token}</code><button className="btn btn-sm" onClick={(e) => copy('token', token, e)}>{copyLabel('token')}</button></div>
          : <div className="muted small">{tokenInfo?.connected ? 'A token is active. Generating a new one revokes it.' : 'No token yet.'}</div>}
        <div><button className="btn btn-primary btn-sm" onClick={onGenerate}>{tokenInfo?.connected ? 'Generate new token' : 'Generate token'}</button></div>
        {token && <div className="muted small">{demo ? 'Demo token: it does not connect to anything.' : 'Shown once. Paste it into the extension now.'}</div>}
      </div>
    </div>
  );
}
