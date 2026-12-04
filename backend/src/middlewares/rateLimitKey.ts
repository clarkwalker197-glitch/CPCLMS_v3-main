import { ipKeyGenerator } from 'express-rate-limit';
import jwt from 'jsonwebtoken';

interface RateLimitRequest {
  headers: {
    authorization?: string | string[];
  };
  ip?: string;
}

export function createApiRateLimitKeyGenerator(secret: string) {
  return (req: RateLimitRequest): string => {
    const authorization = req.headers.authorization;
    const token =
      typeof authorization === 'string'
        ? authorization.match(/^Bearer\s+(.+)$/i)?.[1]
        : undefined;

    if (token) {
      try {
        const payload = jwt.verify(token, secret);
        if (
          typeof payload !== 'string' &&
          typeof payload.userId === 'string' &&
          payload.userId.length > 0
        ) {
          return `user:${payload.userId}`;
        }
      } catch {
        // Invalid or expired tokens use the anonymous IP bucket.
      }
    }

    return `ip:${req.ip ? ipKeyGenerator(req.ip) : 'unknown'}`;
  };
}
