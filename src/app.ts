import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import multer from 'multer';
import { requireAuth, requirePermission } from './middleware/auth.ts';
import adminRouter from './routes/admin.ts';
import playerRouter from './routes/player.ts';
import {
  getStorageStatusSummary,
  streamLocalSignedMedia,
  verifyS3BucketConnection,
} from './services/storage.ts';

export interface ExpressAppOptions {
  serverless?: boolean;
}

export function createExpressApp(options: ExpressAppOptions = {}) {
  const isServerless = Boolean(options.serverless);
  const app = express();
  app.set('trust proxy', 1);

  // Normalize Netlify Function prefix when invoked via /.netlify/functions/api/*
  app.use((req, _res, next) => {
    if (req.url === '/.netlify/functions/api' || req.url === '/.netlify/functions/api/') {
      req.url = '/api';
    } else if (req.url.startsWith('/.netlify/functions/api/')) {
      req.url = '/api' + req.url.slice('/.netlify/functions/api'.length);
    }
    next();
  });

  // Global security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '5mb' }));

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
      const nfIp = req.headers['x-nf-client-connection-ip'];
      if (typeof nfIp === 'string' && nfIp.trim()) return ipKeyGenerator(nfIp.trim());
      const fwd = req.headers['x-forwarded-for'];
      if (typeof fwd === 'string' && fwd.trim()) return ipKeyGenerator(fwd.split(',')[0].trim());
      return req.ip ? ipKeyGenerator(req.ip) : req.socket?.remoteAddress || 'unknown';
    },
    validate: { ip: false, xForwardedForHeader: false, keyGeneratorIpFallback: false },
  });
  app.use('/api', apiLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'BistroScreen Signage CMS',
      realtime: !isServerless,
      serverless: isServerless,
      storage: getStorageStatusSummary(),
      timestamp: new Date().toISOString(),
    });
  });

  // Authenticated S3/R2 storage connectivity diagnostic (performs ListObjectsV2)
  app.get(
    '/api/diagnostics/storage',
    requireAuth,
    requirePermission('media:write'),
    async (_req, res) => {
      try {
        const result = await verifyS3BucketConnection();
        res.json(result);
      } catch (error) {
        console.error('GET /api/diagnostics/storage unexpected error:', error);
        res.status(500).json({
          ok: false,
          errorName: 'DiagnosticFailure',
          errorMessage: error instanceof Error ? error.message : 'Storage diagnostic check failed',
        });
      }
    }
  );

  // Short-lived HMAC-signed local storage media delivery with HTTP Range support
  app.get('/api/storage/signed/:token', streamLocalSignedMedia);

  // Domain API routers
  app.use('/api/admin', adminRouter);
  app.use('/api/player', playerRouter);

  // Structured JSON error handler for Multer & API middleware errors
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (!req.path.startsWith('/api/')) {
      return next(err);
    }
    if (err instanceof multer.MulterError) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return res.status(status).json({ error: err.message });
    }
    const message = err instanceof Error ? err.message : 'Internal server error';
    console.error('Unhandled API error:', err);
    return res.status(500).json({ error: message });
  });

  return app;
}
