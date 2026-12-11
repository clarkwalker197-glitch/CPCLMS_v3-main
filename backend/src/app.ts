// ============================================================
// Smart Library Management System - Express Application Entry Point
// ============================================================

import express from 'express';
import fs from 'fs/promises';
import path from 'path';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { prisma } from './config';
import { env } from './config/env';
import routes from './routes';
import { apiLimiter } from './middlewares/rateLimiter';
import { errorHandler } from './middlewares/errorHandler';
import {
  archiveRetentionService,
  notificationService,
  purgeExpiredActivityLogs,
  transactionService,
} from './services';
import { PROFILES_DIR, UPLOADS_ROOT } from './middlewares/upload';

const app = express();
const configuredOrigins = (Array.isArray(env.FRONTEND_URL)
  ? env.FRONTEND_URL
  : [env.FRONTEND_URL])
  .flatMap((origin) => origin.split(','))
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);
const allowedOrigins = new Set([
  ...configuredOrigins,
  'https://cpc-library.online',
  'https://www.cpc-library.online',
  'http://localhost:3000',
  'http://localhost:4000',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:4000',
  'https://localhost:3000',
  'https://localhost:4000',
  'https://127.0.0.1:3000',
  'https://127.0.0.1:4000',
]);

const corsMiddleware = cors({
  origin: (origin, callback) => {
    callback(null, !origin || allowedOrigins.has(origin));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
  optionsSuccessStatus: 204,
});

// ============================================================
// CORS must run before all other middleware so preflight and error
// responses receive the appropriate CORS headers.
// ============================================================
app.options('*', corsMiddleware);
app.use(corsMiddleware);

// ============================================================
// Security Middleware
// ============================================================
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

app.get('/healthz', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ status: 'ok' });
  } catch (error) {
    console.error('Health check could not reach the database:', error);
    res.status(503).json({ status: 'unavailable' });
  }
});

// ============================================================
// Body Parsing
// ============================================================
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser(env.COOKIE_SECRET));

// ============================================================
// Uploaded Files (e-book files, cover images)
// ============================================================
const missingProfileImage = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" rx="48" fill="#27272a"/><circle cx="48" cy="36" r="17" fill="#71717a"/><path d="M17 84c3-17 15-26 31-26s28 9 31 26" fill="#71717a"/></svg>`;
app.get('/uploads/profiles/:filename', async (req, res, next) => {
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Cache-Control', 'no-store');
  const filename = req.params.filename;
  if (path.basename(filename) !== filename) {
    res.status(400).end();
    return;
  }

  const filePath = path.resolve(PROFILES_DIR, filename);
  try {
    const stats = await fs.stat(filePath);
    if (!stats.isFile()) {
      res.status(200).type('image/svg+xml').send(missingProfileImage);
      return;
    }
    res.sendFile(filePath, (error) => {
      if (error) next(error);
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      next(error);
      return;
    }
    res.status(200).type('image/svg+xml').send(missingProfileImage);
  }
});
app.use(
  '/uploads',
  (req, res, next) => {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    next();
  },
  express.static(UPLOADS_ROOT)
);

// ============================================================
// Rate Limiting (global)
// ============================================================
app.use('/api', apiLimiter);

// ============================================================
// API Routes
// ============================================================
app.use('/api', routes);

// ============================================================
// 404 Handler
// ============================================================
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    error: 'Route not found',
  });
});

// ============================================================
// Global Error Handler (must be last)
// ============================================================
app.use(errorHandler);

// ============================================================
// Start Server (with graceful port fallback on EADDRINUSE)
// ============================================================
function startServer(port: number, maxRetries = 3): void {
  const server = app.listen(port, '0.0.0.0');

  server.on('listening', () => {
    const actualPort = (server.address() as any).port;
    console.log(`🚀  Library API server running on http://localhost:${actualPort}`);
    console.log(`📚  Environment: ${env.NODE_ENV}`);
    console.log(`🔗  Frontend URL: ${env.FRONTEND_URL}`);

    if (env.NODE_ENV === 'development') {
      console.log('');
      console.log('   Available routes:');
      console.log('   POST   /api/auth/login');
      console.log('   POST   /api/auth/register');
      console.log('   GET    /api/auth/me');
      console.log('   GET    /api/books');
      console.log('   GET    /api/books/:id');
      console.log('   POST   /api/books               (LIBRARIAN)');
      console.log('   PUT    /api/books/:id            (LIBRARIAN)');
      console.log('   DELETE /api/books/:id            (LIBRARIAN)');
      console.log('   GET    /api/ebooks');
      console.log('   GET    /api/ebooks/:id');
      console.log('   POST   /api/ebooks               (LIBRARIAN)');
      console.log('   PUT    /api/ebooks/:id            (LIBRARIAN)');
      console.log('   DELETE /api/ebooks/:id            (LIBRARIAN)');
      console.log('   GET    /api/categories');
      console.log('   GET    /api/categories/:id');
      console.log('   POST   /api/categories            (LIBRARIAN)');
      console.log('   PUT    /api/categories/:id         (LIBRARIAN)');
      console.log('   DELETE /api/categories/:id         (LIBRARIAN)');
      console.log('   POST   /api/transactions/requests');
      console.log('   GET    /api/transactions/requests');
      console.log('   PUT    /api/transactions/requests/:id/approve');
      console.log('   PUT    /api/transactions/requests/:id/reject');
      console.log('   GET    /api/transactions');
      console.log('   GET    /api/transactions/:id');
      console.log('   PUT    /api/transactions/:id/return          (QR or ID)');
      console.log('   PUT    /api/transactions/:id/pay-fine');
      console.log('   POST   /api/transactions/check-overdue');
      console.log('   GET    /api/transactions/my-count');
      console.log('   POST   /api/reservations');
      console.log('   GET    /api/reservations');
      console.log('   PUT    /api/reservations/:id/cancel');
      console.log('   GET    /api/policies                       (LIBRARIAN)');
      console.log('   GET    /api/policies/:key                  (LIBRARIAN)');
      console.log('   PUT    /api/policies                       (LIBRARIAN)');
      console.log('   DELETE /api/policies/:key                  (LIBRARIAN)');
      console.log('');
    }
  });

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.warn(`⚠️  Port ${port} is already in use.`);
      if (maxRetries > 0) {
        const nextPort = port + 1;
        console.log(`🔁  Retrying with port ${nextPort}...`);
        startServer(nextPort, maxRetries - 1);
      } else {
        console.error('❌  Could not find an available port after multiple attempts.');
        process.exit(1);
      }
    } else {
      console.error('❌  Server error:', err.message);
      process.exit(1);
    }
  });
}

startServer(Number(process.env.PORT) || 4000);

if (env.BACKGROUND_JOBS_ENABLED) {
  const ARCHIVE_RETENTION_INTERVAL_MS = 24 * 60 * 60 * 1000;
  const ACTIVITY_LOG_RETENTION_INTERVAL_MS = 24 * 60 * 60 * 1000;
  const DUE_REMINDER_INTERVAL_MS = 60 * 60 * 1000;
  const OVERDUE_CHECK_INTERVAL_MS = 60 * 60 * 1000;

  void archiveRetentionService.purgeExpiredArchives().catch((error) => {
    console.error('Archive retention check failed at startup:', error);
  });

  void archiveRetentionService.archiveInactiveUsers().catch((error) => {
    console.error('Inactive user archive check failed at startup:', error);
  });

  void notificationService.sendDueDateReminders().catch((error) => {
    console.error('Due-date reminder check failed at startup:', error);
  });

  void transactionService.checkOverdueTransactions().catch((error) => {
    console.error('Overdue transaction check failed at startup:', error);
  });

  void purgeExpiredActivityLogs().catch((error) => {
    console.error('Activity log retention check failed at startup:', error);
  });

  setInterval(() => {
    void archiveRetentionService.purgeExpiredArchives().catch((error) => {
      console.error('Scheduled archive retention check failed:', error);
    });
  }, ARCHIVE_RETENTION_INTERVAL_MS);

  setInterval(() => {
    void archiveRetentionService.archiveInactiveUsers().catch((error) => {
      console.error('Scheduled inactive user archive check failed:', error);
    });
  }, ARCHIVE_RETENTION_INTERVAL_MS);

  setInterval(() => {
    void purgeExpiredActivityLogs().catch((error) => {
      console.error('Scheduled activity log retention check failed:', error);
    });
  }, ACTIVITY_LOG_RETENTION_INTERVAL_MS);

  setInterval(() => {
    void notificationService.sendDueDateReminders().catch((error) => {
      console.error('Scheduled due-date reminder check failed:', error);
    });
  }, DUE_REMINDER_INTERVAL_MS);

  setInterval(() => {
    void transactionService.checkOverdueTransactions().catch((error) => {
      console.error('Scheduled overdue transaction check failed:', error);
    });
  }, OVERDUE_CHECK_INTERVAL_MS);
}

export default app;
