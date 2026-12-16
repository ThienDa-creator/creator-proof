import { PrimusNetwork } from '@primuslabs/network-js-sdk'
import { ethers } from 'ethers'

export type ChainKey = 'base-sepolia' | 'base'

export const CHAINS: Record<ChainKey, {
  id: number; name: string; rpc: string; explorer: string; testnet: boolean
}> = {
  'base-sepolia': {
    id: 84532, name: 'Base Sepolia', rpc: 'https://sepolia.base.org',
    explorer: 'https://sepolia.basescan.org', testnet: true,
  },
  base: {
    id: 8453, name: 'Base', rpc: 'https://mainnet.base.org',
    explorer: 'https://basescan.org', testnet: false,
  },
}

/** Public template from the official primus-labs/zktls-demo network-sdk-example. */
export const X_OWNERSHIP_TEMPLATE = '2e3160ae-8b1e-45e3-8c59-426366278b9d'

export type ProofStep = 'idle' | 'connecting' | 'submitting' | 'attesting' | 'verifying' | 'done' | 'error'

export interface ProofResult {
  templateId: string
  chain: ChainKey
  address: string
  taskId?: string
  taskTxHash?: string
  reportTxHash?: string
  /** Parsed attestation payload, e.g. { screen_name: "…" } */
  data: Record<string, unknown>
  raw: unknown
  createdAt: string
}

let primusNetwork: any = null
let signer: any = null
let userAddress = ''
let activeChain: ChainKey | null = null

export function hasWallet() {
  return typeof window !== 'undefined' && !!window.ethereum
}

async function switchChain(chain: ChainKey) {
  const c = CHAINS[chain]
  const hex = '0x' + c.id.toString(16)
  try {
    await window.ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: hex }] })
  } catch (err: any) {
    if (err?.code === 4902) {
      await window.ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [{
          chainId: hex, chainName: c.name, rpcUrls: [c.rpc],
          nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 },
          blockExplorerUrls: [c.explorer],
        }],
      })
    } else throw err
  }
}

/** Connect wallet, move it to the chosen chain and initialise the Primus SDK. */
export async function connect(chain: ChainKey): Promise<string> {
  if (!hasWallet()) throw new Error('No EVM wallet found. Install MetaMask (or Rabby) and reload.')
  const accounts: string[] = await window.ethereum.request({ method: 'eth_requestAccounts' })
  if (!accounts?.length) throw new Error('Wallet returned no account.')
  userAddress = accounts[0]
  await switchChain(chain)
  const provider = new ethers.providers.Web3Provider(window.ethereum)
  signer = provider.getSigner()
  primusNetwork = new PrimusNetwork()
  await primusNetwork.init(signer, CHAINS[chain].id)
  activeChain = chain
  return userAddress
}

export function parseAttestationData(raw: unknown): Record<string, unknown> {
  if (!raw) return {}
  if (typeof raw === 'object') return raw as Record<string, unknown>
  if (typeof raw === 'string') {
    try { const p = JSON.parse(raw); return typeof p === 'object' && p ? p : { value: p } }
    catch { return { value: raw } }
  }
  return { value: raw }
}

/**
 * Full zkTLS flow:
 * 1) submitTask registers the attestation task on-chain (small gas tx)
 * 2) attest() opens the Primus extension — the user logs into X there and the
 *    extension generates the proof locally; the password never leaves the device
 * 3) verifyAndPollTaskResult waits for the attestor report to land on-chain
 */
export async function runProof(
  chain: ChainKey,
  templateId: string,
  onStep: (s: ProofStep) => void,
): Promise<ProofResult> {
  if (!primusNetwork || activeChain !== chain) {
    onStep('connecting')
    await connect(chain)
  }
  onStep('submitting')
  const submitTaskParams = { templateId, address: userAddress }
  const submitTaskResult: any = await primusNetwork.submitTask(submitTaskParams)

  onStep('attesting')
  const attestResult: any[] = await primusNetwork.attest({ ...submitTaskParams, ...submitTaskResult })
  const item = attestResult?.[0] ?? {}

  onStep('verifying')
  let taskResult: any = null
  if (item.taskId && item.reportTxHash) {
    taskResult = await primusNetwork.verifyAndPollTaskResult({
      taskId: item.taskId, reportTxHash: item.reportTxHash,
    })
  }

  const data = parseAttestationData(item?.attestation?.data ?? item?.data)
  onStep('done')
  return {
    templateId,
    chain,
    address: userAddress,
    taskId: item.taskId,
    taskTxHash: submitTaskResult?.taskTxHash,
    reportTxHash: item.reportTxHash,
    data,
    raw: { attestation: item, taskResult },
    createdAt: new Date().toISOString(),
  }
}

export function friendlyError(err: unknown): string {
  const msg = (err as any)?.message ?? String(err)
  if (/user rejected|denied/i.test(msg)) return 'You rejected the wallet request. Nothing was sent.'
  if (/insufficient funds/i.test(msg)) return 'Not enough ETH for gas on this chain. On Base Sepolia, grab free test ETH from a faucet first.'
  if (/extension|not installed|timeout/i.test(msg)) return 'The Primus extension did not respond. Install/enable it (v0.3.44+), then try again — the proof is generated inside the extension.'
  return msg
}
