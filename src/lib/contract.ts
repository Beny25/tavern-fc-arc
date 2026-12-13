/**
 * TavernFCCards: the Arc Testnet contract for card ownership.
 * Public Arc Testnet deployment below; VITE_TAVERN_CARDS_ADDRESS can override it.
 * Soulbound battle points + player levels are onchain; ghost-team
 * snapshots are free soulbound cards only (v6: premium collectibles revert);
 * snapshots, seeds and contract-verified results are onchain too.
 */
import { isAddress, type Address } from 'viem'

export const ARC_CHAIN_ID = 5042002

const raw =
  import.meta.env.VITE_TAVERN_CARDS_ADDRESS ||
  '0x0a0741e57d6059d88a01141bab77e065136638c8'
export const CARDS_ADDRESS: Address | undefined = raw && isAddress(raw) ? raw : undefined
/** Previous v5 deployment, read-only: lets the UI offer one-click team restore after the v6 upgrade. */
export const LEGACY_CARDS_ADDRESS: Address = '0x3a67bea89b998b83ddd6667eee13f8c6859bf9a0'

/** v6 deployment transaction (Arc Testnet); env can override for display. */
export const CARDS_DEPLOY_TX: string =
  import.meta.env.VITE_TAVERN_CARDS_DEPLOY_TX ||
  '0x89269874f739403f00b3887b9172afc09419bc9665a56baac72190b374e8da15'

/** RPC for reads. Defaults to the endpoint named in the project brief; falls back to the registry. */
export const ARC_RPC_URL: string =
  (import.meta.env.VITE_ARC_TESTNET_RPC_URL) || 'https://rpc.testnet.arc.io'

export const CHAIN_NAME = 'Arc Testnet'

export const addressUrl = (a: string) => `https://testnet.arcscan.app/address/${a}`
export const txUrl = (h: string) => `https://testnet.arcscan.app/tx/${h}`

const cardTuple = {
  type: 'tuple',
  components: [
    { name: 'kind', type: 'uint8' },
    { name: 'templateId', type: 'uint8' },
    { name: 'rarity', type: 'uint8' }, { name: 'premium', type: 'bool' },
  ],
} as const

const ghostTeamTuple = {
  type: 'tuple',
  components: [
    { name: 'owner', type: 'address' },
    { name: 'playerTokenIds', type: 'uint256[5]' },
    { name: 'coachTokenId', type: 'uint256' },
    { name: 'playerTemplates', type: 'uint8[5]' },
    { name: 'playerLevels', type: 'uint8[5]' },
    { name: 'coachTemplate', type: 'uint8' },
    { name: 'formation', type: 'uint8' },
    { name: 'snapshotHash', type: 'bytes32' },
    { name: 'version', type: 'uint256' },
    { name: 'updatedBlock', type: 'uint256' },
    { name: 'exists', type: 'bool' },
  ],
} as const

const battleTuple = {
  type: 'tuple',
  components: [
    { name: 'challenger', type: 'address' },
    { name: 'defender', type: 'address' },
    { name: 'commitment', type: 'bytes32' },
    { name: 'commitBlock', type: 'uint256' },
    { name: 'nonce', type: 'uint256' },
    { name: 'challengerTemplates', type: 'uint8[5]' },
    { name: 'challengerLevels', type: 'uint8[5]' },
    { name: 'challengerCoach', type: 'uint8' },
    { name: 'challengerFormation', type: 'uint8' },
    { name: 'challengerHash', type: 'bytes32' },
    { name: 'defenderTemplates', type: 'uint8[5]' },
    { name: 'defenderLevels', type: 'uint8[5]' },
    { name: 'defenderCoach', type: 'uint8' },
    { name: 'defenderFormation', type: 'uint8' },
    { name: 'defenderHash', type: 'bytes32' },
    { name: 'state', type: 'uint8' },
    { name: 'seed', type: 'bytes32' },
    { name: 'challengerGoals', type: 'uint8' },
    { name: 'defenderGoals', type: 'uint8' },
    { name: 'winner', type: 'uint8' },
  ],
} as const

export const cardsAbi = [
  { type: 'function', name: 'claimStarterPack', stateMutability: 'nonpayable', inputs: [], outputs: [] },
  { type: 'function', name: 'commitDailyPack', stateMutability: 'nonpayable', inputs: [{ name: 'commitment', type: 'bytes32' }], outputs: [] },
  { type: 'function', name: 'revealDailyPack', stateMutability: 'nonpayable', inputs: [{ name: 'secret', type: 'bytes32' }], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'currentDay', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint256' }] },
  {
    type: 'function', name: 'dailyState', stateMutability: 'view',
    inputs: [{ name: 'player', type: 'address' }],
    outputs: [
      { name: 'pending', type: 'bool' }, { name: 'commitDay', type: 'uint256' },
      { name: 'revealDeadlineBlock', type: 'uint256' }, { name: 'lastDay', type: 'uint256' },
      { name: 'streak', type: 'uint256' }, { name: 'canCommitToday', type: 'bool' },
    ],
  },
  {
    type: 'function', name: 'hasClaimedStarterPack', stateMutability: 'view',
    inputs: [{ name: 'player', type: 'address' }], outputs: [{ type: 'bool' }],
  },
  {
    type: 'function', name: 'cardsOfOwner', stateMutability: 'view',
    inputs: [{ name: 'owner', type: 'address' }],
    outputs: [
      { name: 'tokenIds', type: 'uint256[]' },
      { name: 'cards', type: 'tuple[]', components: cardTuple.components },
      { name: 'levels', type: 'uint8[]' },
    ],
  },

  { type:'function',name:'createTeam',stateMutability:'nonpayable',inputs:[{name:'name',type:'string'},{name:'logoId',type:'uint8'}],outputs:[] },
  { type:'function',name:'teamNameOwner',stateMutability:'view',inputs:[{name:'nameHash',type:'bytes32'}],outputs:[{name:'owner',type:'address'}] },
  { type:'function',name:'teamOf',stateMutability:'view',inputs:[{name:'player',type:'address'}],outputs:[{name:'name',type:'string'},{name:'logoId',type:'uint8'},{name:'exists',type:'bool'}] },
  { type:'function',name:'commitPremiumPack',stateMutability:'payable',inputs:[{name:'packType',type:'uint8'},{name:'commitment',type:'bytes32'}],outputs:[] },
  { type:'function',name:'revealPremiumPack',stateMutability:'nonpayable',inputs:[{name:'secret',type:'bytes32'}],outputs:[{type:'uint256'}] },
  { type:'function',name:'premiumState',stateMutability:'view',inputs:[{name:'player',type:'address'}],outputs:[{name:'pending',type:'bool'},{name:'packType',type:'uint8'},{name:'nonce',type:'uint256'},{name:'revealDeadlineBlock',type:'uint256'}] },
  { type:'function',name:'premiumNonce',stateMutability:'view',inputs:[{name:'player',type:'address'}],outputs:[{type:'uint256'}] },
  { type:'function',name:'PREMIUM_PACK_PRICE',stateMutability:'view',inputs:[],outputs:[{type:'uint256'}] },
  { type:'function',name:'listPremium',stateMutability:'nonpayable',inputs:[{name:'tokenId',type:'uint256'},{name:'price',type:'uint256'}],outputs:[] },
  { type:'function',name:'cancelListing',stateMutability:'nonpayable',inputs:[{name:'tokenId',type:'uint256'}],outputs:[] },
  { type:'function',name:'buyPremium',stateMutability:'payable',inputs:[{name:'tokenId',type:'uint256'}],outputs:[] },
  { type:'function',name:'activeListings',stateMutability:'view',inputs:[],outputs:[{name:'tokenIds',type:'uint256[]'},{name:'sellers',type:'address[]'},{name:'prices',type:'uint256[]'}] },
  { type:'function',name:'cardOf',stateMutability:'view',inputs:[{name:'tokenId',type:'uint256'}],outputs:[{name:'card',type:'tuple',components:cardTuple.components}] },
  { type:'function',name:'approve',stateMutability:'nonpayable',inputs:[{name:'to',type:'address'},{name:'tokenId',type:'uint256'}],outputs:[] },
  { type:'function',name:'proceeds',stateMutability:'view',inputs:[{name:'seller',type:'address'}],outputs:[{type:'uint256'}] },
  { type:'function',name:'withdrawProceeds',stateMutability:'nonpayable',inputs:[],outputs:[] },
  { type:'event',name:'PremiumPackRevealed',inputs:[{name:'player',type:'address',indexed:true},{name:'packType',type:'uint8'},{name:'tokenId',type:'uint256'},{name:'rarity',type:'uint8'}] },
  // v4 async PvC ghost-team battles; v6: premium collectibles revert here
  { type:'error',name:'PremiumCardNotAllowed',inputs:[] },
  { type:'function',name:'saveGhostTeam',stateMutability:'nonpayable',inputs:[{name:'playerTokenIds',type:'uint256[5]'},{name:'coachTokenId',type:'uint256'},{name:'formation',type:'uint8'}],outputs:[] },
  { type:'function',name:'ghostTeamOf',stateMutability:'view',inputs:[{name:'player',type:'address'}],outputs:[{name:'ghost',type:'tuple',components:ghostTeamTuple.components}] },
  { type:'function',name:'ghostCount',stateMutability:'view',inputs:[],outputs:[{type:'uint256'}] },
  { type:'function',name:'ghostTeams',stateMutability:'view',inputs:[{name:'offset',type:'uint256'},{name:'limit',type:'uint256'}],outputs:[{name:'teams',type:'tuple[]',components:ghostTeamTuple.components}] },
  { type:'function',name:'battleNonce',stateMutability:'view',inputs:[{name:'player',type:'address'}],outputs:[{type:'uint256'}] },
  { type:'function',name:'startBattle',stateMutability:'nonpayable',inputs:[{name:'defender',type:'address'},{name:'commitment',type:'bytes32'}],outputs:[{type:'uint256'}] },
  { type:'function',name:'revealBattle',stateMutability:'nonpayable',inputs:[{name:'battleId',type:'uint256'},{name:'secret',type:'bytes32'},{name:'claimedChallengerGoals',type:'uint8'},{name:'claimedDefenderGoals',type:'uint8'}],outputs:[{type:'uint8'},{type:'uint8'},{type:'uint8'}] },
  { type:'function',name:'expireBattle',stateMutability:'nonpayable',inputs:[{name:'battleId',type:'uint256'}],outputs:[] },
  { type:'function',name:'battleOf',stateMutability:'view',inputs:[{name:'battleId',type:'uint256'}],outputs:[{name:'battle',type:'tuple',components:battleTuple.components}] },
  { type:'function',name:'pendingBattleOf',stateMutability:'view',inputs:[{name:'player',type:'address'}],outputs:[{name:'exists',type:'bool'},{name:'battleId',type:'uint256'}] },
  { type:'function',name:'battleRecordOf',stateMutability:'view',inputs:[{name:'player',type:'address'}],outputs:[{name:'wins',type:'uint256'},{name:'losses',type:'uint256'},{name:'draws',type:'uint256'}] },
  { type:'function',name:'computeBattleScore',stateMutability:'pure',inputs:[{name:'seed',type:'bytes32'},{name:'home',type:'uint8[5]'},{name:'homeLevels',type:'uint8[5]'},{name:'homeCoach',type:'uint8'},{name:'homeFormation',type:'uint8'},{name:'away',type:'uint8[5]'},{name:'awayLevels',type:'uint8[5]'},{name:'awayCoach',type:'uint8'},{name:'awayFormation',type:'uint8'}],outputs:[{type:'uint8'},{type:'uint8'}] },
  { type:'event',name:'BattleStarted',inputs:[{name:'battleId',type:'uint256',indexed:true},{name:'challenger',type:'address',indexed:true},{name:'defender',type:'address',indexed:true},{name:'commitBlock',type:'uint256'},{name:'challengerHash',type:'bytes32'},{name:'defenderHash',type:'bytes32'}] },
  { type:'function',name:'pointsOf',stateMutability:'view',inputs:[{name:'player',type:'address'}],outputs:[{type:'uint256'}] },
  { type:'function',name:'cardLevelOf',stateMutability:'view',inputs:[{name:'tokenId',type:'uint256'}],outputs:[{type:'uint8'}] },
  { type:'function',name:'upgradeCost',stateMutability:'view',inputs:[{name:'tokenId',type:'uint256'}],outputs:[{type:'uint256'}] },
  { type:'function',name:'upgradePlayer',stateMutability:'nonpayable',inputs:[{name:'tokenId',type:'uint256'}],outputs:[] },
  { type:'event',name:'PointsAwarded',inputs:[{name:'player',type:'address',indexed:true},{name:'amount',type:'uint256'},{name:'balance',type:'uint256'}] },
  { type:'event',name:'PlayerUpgraded',inputs:[{name:'player',type:'address',indexed:true},{name:'tokenId',type:'uint256',indexed:true},{name:'level',type:'uint8'},{name:'cost',type:'uint256'}] },
  { type:'event',name:'BattleRevealed',inputs:[{name:'battleId',type:'uint256',indexed:true},{name:'seed',type:'bytes32'},{name:'challengerGoals',type:'uint8'},{name:'defenderGoals',type:'uint8'},{name:'winner',type:'uint8'}] },
] as const

export const RARITY_BY_INDEX = ['Common', 'Rare', 'Epic', 'Legendary'] as const
