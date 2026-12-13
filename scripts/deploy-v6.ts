#!/usr/bin/env bun
/**
 * Deploy TavernFCCards v6 (premium = optional collectible/tradable extra only;
 * saveGhostTeam/upgradePlayer revert premium, free soulbound core only) to Arc Testnet and seed two honest
 * house ghost teams so the Arena is not empty on day one:
 *   1. the deployer wallet itself ("Tavern Ghosts", Balanced)
 *   2. a throwaway practice wallet funded with a little test gas
 *      ("Practice Ghosts", Front Foot) — its key is generated in memory,
 *      never stored; its frozen snapshot stays challengeable.
 * Then runs one real deployer-vs-practice battle end to end as a live check.
 *
 * The deployer key is read from DEPLOYER_KEY_FILE (default: the VM deployer
 * wallet file; format "<address> <privateKey> ..."). It is never printed.
 * Testnet only (chain 5042002) — the script refuses any other chain.
 *
 * Usage: forge build && bun run scripts/deploy-v6.ts
 */
import { readFileSync } from 'node:fs'
import {
  createPublicClient, createWalletClient, defineChain, encodeAbiParameters,
  http, keccak256, type Account, type Hex,
} from 'viem'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { cardsAbi } from '../src/lib/contract'

const RPC = process.env.ARC_RPC_URL || 'https://rpc.testnet.arc.io'
const KEY_FILE = process.env.DEPLOYER_KEY_FILE
  || '/home/hatch/workspace/goals/gm-ritual-revamp/hidden_files/deployer-wallet.txt'
const EXPECTED_DEPLOYER = '0xe8575e11FF54a9637641d10c842072c8A33dE4C3'

const arcTestnet = defineChain({
  id: 5042002,
  name: 'Arc Testnet',
  nativeCurrency: { name: 'USDC', symbol: 'USDC', decimals: 18 },
  rpcUrls: { default: { http: [RPC] } },
  testnet: true,
})

const artifact = JSON.parse(readFileSync(
  new URL('../contracts/out/TavernFCCards.sol/TavernFCCards.json', import.meta.url), 'utf8',
)) as { bytecode: { object: Hex } }
const bytecode = artifact.bytecode.object

function loadDeployer(): Account {
  const fields = readFileSync(KEY_FILE, 'utf8').trim().split(/\s+/)
  const key = fields.find((f) => /^0x[0-9a-fA-F]{64}$/.test(f)) as Hex | undefined
  if (!key) throw new Error('deployer key file format unexpected')
  const account = privateKeyToAccount(key)
  if (account.address.toLowerCase() !== EXPECTED_DEPLOYER.toLowerCase()) {
    throw new Error(`key file does not match expected deployer ${EXPECTED_DEPLOYER}`)
  }
  return account
}

const publicClient = createPublicClient({ chain: arcTestnet, transport: http(RPC) })
const deployer = loadDeployer()
const wallet = createWalletClient({ account: deployer, chain: arcTestnet, transport: http(RPC) })
const txs: Record<string, string> = {}
const summary: Record<string, unknown> = { deployer: deployer.address, txs }

async function send(label: string, fn: () => Promise<Hex>): Promise<bigint> {
  const hash = await fn()
  const receipt = await publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error(`${label} reverted: ${hash}`)
  txs[label] = hash
  console.log(`${label}: ${hash} (block ${receipt.blockNumber})`)
  return receipt.blockNumber
}

const chainId = await publicClient.getChainId()
if (chainId !== 5042002) throw new Error(`refusing non-Arc-Testnet chain ${chainId}`)
console.log(`deployer ${deployer.address} balance ${await publicClient.getBalance({ address: deployer.address })} wei`)

// 1) Deploy
const deployHash = await wallet.deployContract({ abi: cardsAbi, bytecode })
const deployReceipt = await publicClient.waitForTransactionReceipt({ hash: deployHash })
if (deployReceipt.status !== 'success' || !deployReceipt.contractAddress) {
  throw new Error(`deploy failed: ${deployHash}`)
}
const address = deployReceipt.contractAddress
summary.contract = address
txs.deploy = deployHash
console.log(`contract: ${address} tx ${deployHash} block ${deployReceipt.blockNumber}`)
const code = await publicClient.getCode({ address })
console.log(`runtime code bytes: ${code ? (code.length - 2) / 2 : 0}`)

// Sanity: fixed score vector shared with forge + TS tests must read 3:4.
const [vh, va] = await publicClient.readContract({
  address, abi: cardsAbi, functionName: 'computeBattleScore',
  args: [`0x${'11'.repeat(32)}`, [5, 4, 2, 3, 0], [1, 1, 1, 1, 1], 0, 0, [5, 4, 2, 3, 1], [1, 1, 1, 1, 1], 1, 1],
})
if (vh !== 3 || va !== 4) throw new Error(`score vector mismatch onchain: ${vh}:${va}`)
console.log('computeBattleScore vector ok: 3:4')

async function seedGhost(
  label: string, account: Account, teamName: string, logoId: number,
  formation: number, coachTemplate: number, fwdTemplate: number,
): Promise<void> {
  const client = createWalletClient({ account, chain: arcTestnet, transport: http(RPC) })
  const [, , teamExists] = await publicClient.readContract({
    address, abi: cardsAbi, functionName: 'teamOf', args: [account.address],
  })
  if (!teamExists) {
    await send(`${label} createTeam`, () => client.writeContract({
      address, abi: cardsAbi, functionName: 'createTeam', args: [teamName, logoId],
    }))
  }
  const claimed = await publicClient.readContract({
    address, abi: cardsAbi, functionName: 'hasClaimedStarterPack', args: [account.address],
  })
  if (!claimed) {
    await send(`${label} claimStarterPack`, () => client.writeContract({
      address, abi: cardsAbi, functionName: 'claimStarterPack',
    }))
  }
  const [ids, cards] = await publicClient.readContract({
    address, abi: cardsAbi, functionName: 'cardsOfOwner', args: [account.address],
  })
  const find = (kind: number, templateId: number): bigint => {
    const i = cards.findIndex((c) => c.kind === kind && c.templateId === templateId)
    if (i < 0) throw new Error(`${label}: missing kind ${kind} template ${templateId}`)
    return ids[i]
  }
  // Slot order [GK, DEF, MID, MID, FWD] from starter templates [5, 4, 2, 3, fwd].
  const five: [bigint, bigint, bigint, bigint, bigint] =
    [find(0, 5), find(0, 4), find(0, 2), find(0, 3), find(0, fwdTemplate)]
  await send(`${label} saveGhostTeam`, () => client.writeContract({
    address, abi: cardsAbi, functionName: 'saveGhostTeam',
    args: [five, find(1, coachTemplate), formation],
  }))
}

// 2) House ghost #1: the deployer.
await seedGhost('deployer', deployer, 'Tavern Ghosts', 1, 0, 0, 0)

// 3) House ghost #2: throwaway practice wallet (key never stored).
const practice = privateKeyToAccount(generatePrivateKey())
summary.practiceGhost = practice.address
const fundHash = await wallet.sendTransaction({ to: practice.address, value: 100_000_000_000_000_000n }) // 0.1 test USDC
await publicClient.waitForTransactionReceipt({ hash: fundHash })
txs.fundPractice = fundHash
console.log(`practice ghost ${practice.address} funded: ${fundHash}`)
await seedGhost('practice', practice, 'Practice Ghosts', 4, 1, 1, 1)

console.log(`ghostCount: ${await publicClient.readContract({ address, abi: cardsAbi, functionName: 'ghostCount' })}`)

// 3b) Live v6 rule check: mint a premium coach collectible for the deployer,
// then prove saveGhostTeam with it reverts PremiumCardNotAllowed (simulation,
// no state change). Premium = tradable extra only, never Arena-usable.
{
  const packNonce = await publicClient.readContract({ address, abi: cardsAbi, functionName: 'premiumNonce', args: [deployer.address] })
  const packSecretBytes = new Uint8Array(32)
  crypto.getRandomValues(packSecretBytes)
  const packSecret: Hex = `0x${[...packSecretBytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`
  const packCommitment = keccak256(encodeAbiParameters(
    [{ type: 'address' }, { type: 'bytes32' }, { type: 'uint8' }, { type: 'uint256' }],
    [deployer.address, packSecret, 2, packNonce],
  ))
  const price = await publicClient.readContract({ address, abi: cardsAbi, functionName: 'PREMIUM_PACK_PRICE' })
  const commitBlock = await send('premium commitPremiumPack (coach)', () => wallet.writeContract({
    address, abi: cardsAbi, functionName: 'commitPremiumPack', args: [2, packCommitment], value: price,
  }))
  while ((await publicClient.getBlockNumber()) <= commitBlock + 1n) {
    await new Promise((r) => setTimeout(r, 1000))
  }
  await send('premium revealPremiumPack (coach)', () => wallet.writeContract({
    address, abi: cardsAbi, functionName: 'revealPremiumPack', args: [packSecret],
  }))
  const [ids, cards] = await publicClient.readContract({
    address, abi: cardsAbi, functionName: 'cardsOfOwner', args: [deployer.address],
  })
  const premiumCoachIdx = cards.findIndex((c) => c.premium && c.kind === 1)
  if (premiumCoachIdx < 0) throw new Error('premium coach not found after reveal')
  const premiumCoachId = ids[premiumCoachIdx]
  const findFree = (kind: number, templateId: number): bigint => {
    const i = cards.findIndex((c) => !c.premium && c.kind === kind && c.templateId === templateId)
    if (i < 0) throw new Error(`missing free kind ${kind} template ${templateId}`)
    return ids[i]
  }
  const freeFive: [bigint, bigint, bigint, bigint, bigint] =
    [findFree(0, 5), findFree(0, 4), findFree(0, 2), findFree(0, 3), findFree(0, 0)]
  let reverted = false
  try {
    await publicClient.simulateContract({
      address, abi: cardsAbi, functionName: 'saveGhostTeam',
      args: [freeFive, premiumCoachId, 0], account: deployer.address,
    })
  } catch (e) {
    reverted = String(e).includes('PremiumCardNotAllowed')
    if (!reverted) throw e
  }
  if (!reverted) throw new Error('saveGhostTeam with premium coach did NOT revert')
  summary.premiumCoachTokenId = premiumCoachId.toString()
  summary.premiumGhostRevert = 'PremiumCardNotAllowed'
  console.log(`premium coach #${premiumCoachId} correctly rejected from ghost team (PremiumCardNotAllowed)`)
}

// 4) Live battle check: deployer challenges the practice ghost.
const nonce = await publicClient.readContract({ address, abi: cardsAbi, functionName: 'battleNonce', args: [deployer.address] })
const secretBytes = new Uint8Array(32)
crypto.getRandomValues(secretBytes)
const secret: Hex = `0x${[...secretBytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`
const commitment = keccak256(encodeAbiParameters(
  [{ type: 'address' }, { type: 'bytes32' }, { type: 'address' }, { type: 'uint256' }],
  [deployer.address, secret, practice.address, nonce],
))
await send('battle startBattle', () => wallet.writeContract({
  address, abi: cardsAbi, functionName: 'startBattle', args: [practice.address, commitment],
}))
const [, battleId] = await publicClient.readContract({
  address, abi: cardsAbi, functionName: 'pendingBattleOf', args: [deployer.address],
})
const battle = await publicClient.readContract({ address, abi: cardsAbi, functionName: 'battleOf', args: [battleId] })
console.log(`battle ${battleId} committed at block ${battle.commitBlock}`)
while ((await publicClient.getBlockNumber()) <= battle.commitBlock + 1n) {
  await new Promise((r) => setTimeout(r, 1000))
}
const future = await publicClient.getBlock({ blockNumber: battle.commitBlock + 1n })
if (!future.hash) throw new Error('future block hash unavailable')
const seed = keccak256(encodeAbiParameters(
  [{ type: 'bytes32' }, { type: 'bytes32' }, { type: 'uint256' }, { type: 'bytes32' }, { type: 'bytes32' }],
  [secret, future.hash, battleId, battle.challengerHash, battle.defenderHash],
))
const [hg, ag] = await publicClient.readContract({
  address, abi: cardsAbi, functionName: 'computeBattleScore',
  args: [seed, [...battle.challengerTemplates] as [number, number, number, number, number],
    [...battle.challengerLevels] as [number, number, number, number, number],
    battle.challengerCoach, battle.challengerFormation,
    [...battle.defenderTemplates] as [number, number, number, number, number],
    [...battle.defenderLevels] as [number, number, number, number, number],
    battle.defenderCoach, battle.defenderFormation],
})
console.log(`derived seed ${seed} expected score ${hg}:${ag}`)
await send('battle revealBattle', () => wallet.writeContract({
  address, abi: cardsAbi, functionName: 'revealBattle', args: [battleId, secret, hg, ag],
}))
const final = await publicClient.readContract({ address, abi: cardsAbi, functionName: 'battleOf', args: [battleId] })
if (final.state !== 1 || final.challengerGoals !== hg || final.defenderGoals !== ag) {
  throw new Error('battle final state mismatch')
}
const [deployerPoints, practicePoints] = await Promise.all([
  publicClient.readContract({ address, abi: cardsAbi, functionName: 'pointsOf', args: [deployer.address] }),
  publicClient.readContract({ address, abi: cardsAbi, functionName: 'pointsOf', args: [practice.address] }),
])
summary.points = { deployer: deployerPoints.toString(), practice: practicePoints.toString() }
console.log(`points after battle: deployer=${deployerPoints} practice=${practicePoints}`)
summary.battle = { id: battleId.toString(), seed, score: `${hg}:${ag}`, winner: final.winner }
console.log(`battle recorded onchain: ${hg}:${ag} winner=${final.winner}`)
console.log(JSON.stringify(summary, null, 2))
