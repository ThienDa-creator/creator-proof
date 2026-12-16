# CreatorProof — prove your X account, bind it to your wallet

A small dApp built on **Primus zkTLS** (`@primuslabs/network-js-sdk`) that lets a creator
prove they own an X account and bind that identity to an EVM wallet — without sharing a
password and without trusting a screenshot.

Built as a Primus **Community XP · Builder track** contribution.

## Why

Creator campaigns, allowlists and airdrops keep asking people to "prove it's your account"
with screenshots or DMs. Screenshots are fakeable and leak private data. A zkTLS attestation
is generated locally in the Primus extension, signed by Primus attestors, and reported
on-chain, so anyone can re-verify exactly one fact: this wallet controls this X account.

## How it works

1. **Connect wallet** — MetaMask/Rabby, Base Sepolia (free testnet, default) or Base.
2. **Submit task** — `primusNetwork.submitTask({ templateId, address })` registers the
   attestation task on-chain. Default template is the official X Account Ownership
   template from `primus-labs/zktls-demo`; any template ID from the
   [Primus Developer Hub](https://dev.primuslabs.xyz) can be pasted instead.
3. **Attest** — `primusNetwork.attest(...)` opens the Primus browser extension. The user
   logs into X there; the proof is generated on-device. Credentials never reach this app.
4. **Verify** — `verifyAndPollTaskResult` waits for the attestor report, then the app shows
   a shareable proof card (screen name ↔ wallet, task ID, tx links), a copy-ready share
   post, and a downloadable attestation JSON. Past proofs are kept in localStorage.

## Run it

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # production build in dist/
```

Requirements: an EVM wallet, the
[Primus extension](https://chromewebstore.google.com/detail/primus-prev-pado/oeiomhmbaapihbilkfkhmlajkeegnjhe)
(v0.3.44+), and a little ETH for gas — free test ETH on Base Sepolia from any faucet.

## Security notes

- This app never sees your X password or session; login happens inside the Primus extension.
- It only ever requests `eth_requestAccounts` and the SDK's task transaction. Always check
  the network and template ID in your wallet before signing.
- No backend, no analytics, no keys. Attestations you download are yours to share or keep.

## Roadmap

- More one-click templates (GitHub contributions, exchange account ownership, follower thresholds)
- A public verifier page: paste a task ID, see the bound identity
- Optional on-chain registry contract so campaigns can check proofs in one call

MIT
