import { useEffect, useMemo, useState } from 'react'
import {
  CHAINS, X_OWNERSHIP_TEMPLATE, connect, friendlyError, hasWallet, runProof,
  type ChainKey, type ProofResult, type ProofStep,
} from './primus'

const HISTORY_KEY = 'creatorproof.history.v1'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const STEPS: { key: ProofStep; label: string; hint: string }[] = [
  { key: 'connecting', label: 'Connect wallet', hint: 'MetaMask / Rabby on Base' },
  { key: 'submitting', label: 'Submit task on-chain', hint: 'Registers the proof request' },
  { key: 'attesting', label: 'Prove in Primus extension', hint: 'Log into X inside the extension — password stays local' },
  { key: 'verifying', label: 'Attestor confirms', hint: 'Waiting for the on-chain report' },
  { key: 'done', label: 'Proof ready', hint: 'Share it anywhere' },
]

function short(addr: string) { return addr ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : '' }

function loadHistory(): ProofResult[] {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]') } catch { return [] }
}

export default function App() {
  const [chain, setChain] = useState<ChainKey>('base-sepolia')
  const [address, setAddress] = useState('')
  const [customTemplate, setCustomTemplate] = useState('')
  const [useCustom, setUseCustom] = useState(false)
  const [step, setStep] = useState<ProofStep>('idle')
  const [result, setResult] = useState<ProofResult | null>(null)
  const [error, setError] = useState('')
  const [history, setHistory] = useState<ProofResult[]>(loadHistory)
  const [copied, setCopied] = useState(false)

  const templateId = useCustom ? customTemplate.trim() : X_OWNERSHIP_TEMPLATE
  const templateValid = UUID_RE.test(templateId)
  const busy = ['connecting', 'submitting', 'attesting', 'verifying'].includes(step)
  const stepIndex = STEPS.findIndex(s => s.key === step)

  useEffect(() => { localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 20))) }, [history])

  const screenName = useMemo(() => {
    const v = result?.data?.screen_name ?? result?.data?.username
    return typeof v === 'string' ? v : ''
  }, [result])

  async function onConnect() {
    setError(''); setStep('connecting')
    try { setAddress(await connect(chain)); setStep('idle') }
    catch (e) { setError(friendlyError(e)); setStep('error') }
  }

  async function onProve() {
    setError(''); setResult(null); setCopied(false)
    try {
      const r = await runProof(chain, templateId, setStep)
      setAddress(r.address); setResult(r)
      setHistory(h => [r, ...h])
    } catch (e) { setError(friendlyError(e)); setStep('error') }
  }

  function shareText(r: ProofResult) {
    const name = screenName ? `@${screenName}` : 'my X account'
    return `I just proved I own ${name} and bound it to wallet ${short(r.address)} with a Primus zkTLS attestation — no password shared, no screenshot trusted. Task ${r.taskId ?? ''} on ${CHAINS[r.chain].name}. Built with @primus_labs zkTLS.`
  }

  function download(r: ProofResult) {
    const blob = new Blob([JSON.stringify(r, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `creatorproof-${r.taskId ?? 'attestation'}.json`
    a.click(); URL.revokeObjectURL(a.href)
  }

  return (
    <main>
      <header>
        <div className="logo">◈ CreatorProof</div>
        <nav>
          <a href="https://www.primuslabs.xyz" target="_blank" rel="noreferrer">Primus</a>
          <a href="https://dev.primuslabs.xyz" target="_blank" rel="noreferrer">Developer Hub</a>
          <a href="https://discord.gg/primuslabs" target="_blank" rel="noreferrer">Discord</a>
        </nav>
      </header>

      <section className="hero">
        <p className="kicker">Built on Primus zkTLS</p>
        <h1>Prove it's your account.<br />Without handing over your password.</h1>
        <p className="sub">
          CreatorProof binds your X account to your wallet with a zkTLS attestation.
          Campaigns, allowlists and creator programs can verify you in one click —
          no screenshots, no DMs from a "support" account, no credentials shared.
        </p>
        <div className="badges">
          <span>🔐 Proof generated locally in the Primus extension</span>
          <span>⛓️ Attestation reported on Base</span>
          <span>🆓 Free on Base Sepolia testnet</span>
        </div>
      </section>

      <section className="card">
        <h2>1 · Choose network</h2>
        <div className="row">
          {(Object.keys(CHAINS) as ChainKey[]).map(k => (
            <button key={k} className={chain === k ? 'chip active' : 'chip'}
              onClick={() => { setChain(k); setAddress(''); setStep('idle') }} disabled={busy}>
              {CHAINS[k].name}{CHAINS[k].testnet ? ' (free)' : ''}
            </button>
          ))}
          <button className="ghost" onClick={onConnect} disabled={busy || !hasWallet()}>
            {address ? `Connected ${short(address)}` : 'Connect wallet'}
          </button>
        </div>
        {!hasWallet() && <p className="warn">No EVM wallet detected — install MetaMask or Rabby, then reload.</p>}
        {chain === 'base-sepolia' && (
          <p className="hint">Need test ETH for gas?{' '}
            <a href="https://www.alchemy.com/faucets/base-sepolia" target="_blank" rel="noreferrer">Alchemy faucet</a>{' · '}
            <a href="https://faucets.chain.link/base-sepolia" target="_blank" rel="noreferrer">Chainlink faucet</a>
          </p>
        )}

        <h2>2 · Choose what to prove</h2>
        <label className="radio">
          <input type="radio" checked={!useCustom} onChange={() => setUseCustom(false)} />
          <span><b>X account ownership</b> — official Primus template, proves your screen name</span>
        </label>
        <label className="radio">
          <input type="radio" checked={useCustom} onChange={() => setUseCustom(true)} />
          <span><b>Custom template</b> — paste any template ID from the Primus Developer Hub</span>
        </label>
        {useCustom && (
          <input className="text" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
            value={customTemplate} onChange={e => setCustomTemplate(e.target.value)} />
        )}
        <p className="hint">You also need the{' '}
          <a href="https://chromewebstore.google.com/detail/primus-prev-pado/oeiomhmbaapihbilkfkhmlajkeegnjhe"
            target="_blank" rel="noreferrer">Primus browser extension</a> (v0.3.44+) — that's where the proof is made.
        </p>

        <h2>3 · Generate proof</h2>
        <button className="primary" onClick={onProve} disabled={busy || !templateValid}>
          {busy ? 'Working…' : 'Prove with zkTLS'}
        </button>
        {!templateValid && <p className="warn">Template ID must be a UUID from dev.primuslabs.xyz.</p>}

        {step !== 'idle' && (
          <ol className="steps">
            {STEPS.map((s, i) => (
              <li key={s.key} className={i < stepIndex || step === 'done' ? 'done' : i === stepIndex ? 'now' : ''}>
                <b>{s.label}</b><span>{s.hint}</span>
              </li>
            ))}
          </ol>
        )}
        {error && <p className="error">{error}</p>}
      </section>

      {result && (
        <section className="card proof">
          <p className="kicker">✅ Attestation verified</p>
          <h2>{screenName ? `@${screenName}` : 'Account'} ↔ {short(result.address)}</h2>
          <dl>
            <div><dt>Network</dt><dd>{CHAINS[result.chain].name}</dd></div>
            <div><dt>Template</dt><dd className="mono">{result.templateId}</dd></div>
            {result.taskId && <div><dt>Task ID</dt><dd className="mono">{result.taskId}</dd></div>}
            {result.taskTxHash && (
              <div><dt>Task tx</dt><dd><a target="_blank" rel="noreferrer"
                href={`${CHAINS[result.chain].explorer}/tx/${result.taskTxHash}`}>{short(result.taskTxHash)} ↗</a></dd></div>
            )}
            {result.reportTxHash && (
              <div><dt>Report tx</dt><dd><a target="_blank" rel="noreferrer"
                href={`${CHAINS[result.chain].explorer}/tx/${result.reportTxHash}`}>{short(result.reportTxHash)} ↗</a></dd></div>
            )}
            <div><dt>Proved data</dt><dd className="mono">{JSON.stringify(result.data)}</dd></div>
          </dl>
          <div className="row">
            <button className="primary small" onClick={async () => {
              await navigator.clipboard.writeText(shareText(result)); setCopied(true)
            }}>{copied ? 'Copied ✓' : 'Copy share post'}</button>
            <button className="ghost" onClick={() => download(result)}>Download attestation JSON</button>
          </div>
        </section>
      )}

      {history.length > 0 && (
        <section className="card">
          <h2>Your proofs on this device</h2>
          <ul className="history">
            {history.map((r, i) => (
              <li key={i}>
                <span>{new Date(r.createdAt).toLocaleString()} · {CHAINS[r.chain].name} · {short(r.address)}</span>
                <button className="ghost small" onClick={() => setResult(r)}>View</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="grid">
        <article><h3>Why not a screenshot?</h3><p>Screenshots are trivially faked and leak private data. A zkTLS attestation is signed by Primus attestors and anchored on-chain — anyone can re-verify it.</p></article>
        <article><h3>What leaves your device?</h3><p>Only the proved fact (e.g. your screen name) and the attestation. Your X password and session stay inside the Primus extension on your machine.</p></article>
        <article><h3>Use it for</h3><p>Creator campaign eligibility, allowlist claims, sybil-resistant airdrops, and binding a social identity to a wallet before a snapshot.</p></article>
      </section>

      <footer>
        Open-source demo built with <code>@primuslabs/network-js-sdk</code>. Testnet proofs have no monetary value.
        Always check the template ID and network in your wallet before signing.
      </footer>
    </main>
  )
}
