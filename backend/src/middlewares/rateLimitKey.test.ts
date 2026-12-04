import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { createApiRateLimitKeyGenerator } from './rateLimitKey';

const secret = 'test-secret-with-more-than-sixteen-characters';
const getRateLimitKey = createApiRateLimitKeyGenerator(secret);

function request(ip: string, token?: string) {
  return {
    ip,
    headers: {
      authorization: token ? `Bearer ${token}` : undefined,
    },
  };
}

const firstUserToken = jwt.sign({ userId: 'user-1' }, secret);
const secondUserToken = jwt.sign({ userId: 'user-2' }, secret);

assert.equal(
  getRateLimitKey(request('203.0.113.1', firstUserToken)),
  'user:user-1',
);
assert.equal(
  getRateLimitKey(request('203.0.113.1', secondUserToken)),
  'user:user-2',
);
assert.equal(
  getRateLimitKey(request('203.0.113.1', 'invalid-token')),
  'ip:203.0.113.1',
);
assert.equal(getRateLimitKey(request('203.0.113.1')), 'ip:203.0.113.1');

console.log('API rate-limit key checks passed');
