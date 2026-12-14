import assert from 'node:assert/strict'
import test from 'node:test'
import { apiUrl } from '../src/utils/apiUrl.js'

test('API paths remain same-origin when VITE_API_BASE_URL is unset', () => {
  assert.equal(apiUrl('/api/auth/session'), '/api/auth/session')
  assert.equal(apiUrl('api/design'), '/api/design')
})
