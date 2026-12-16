import { describe, expect, test } from 'bun:test'
import { friendlyError } from '../src/lib/friendlyError'

describe('friendlyError', () => {
  test('wallet RPC down (Rabby arc.network) is specific, not generic', () => {
    const err = new Error('HTTP request failed.', {
      cause: new Error('URL: https://rpc.testnet.arc.network/ Details: Failed to fetch'),
    })
    const text = friendlyError(err)
    expect(text).toContain('rpc.testnet.arc.io')
    expect(text).not.toContain('Something went wrong')
  })

  test('nested internal JSON-RPC error maps to wallet RPC fix', () => {
    const err = Object.assign(new Error('Something went wrong'), { code: -32603, cause: new Error('Internal JSON-RPC error.') })
    expect(friendlyError(err)).toContain('RPC URL')
  })

  test('insufficient gas points at the faucet', () => {
    expect(friendlyError(new Error('insufficient funds for gas'))).toContain('faucet.circle.com')
  })

  test('already claimed is specific', () => {
    expect(friendlyError(new Error('StarterPackAlreadyClaimed'))).toContain('already claimed')
  })

  test('user rejection stays a cancellation', () => {
    expect(friendlyError(Object.assign(new Error('User rejected the request.'), { code: 4001 }))).toContain('cancelled')
  })
})
