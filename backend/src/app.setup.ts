import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser = require('cookie-parser');
import express = require('express');
import helmet from 'helmet';
import { join } from 'path';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { Lz4ResponseInterceptor } from './common/interceptors/lz4.interceptor';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { decompressJsonLz4 } from './common/utils/lz4.util';
import { AppConfig } from './config/env.validation';

export function configureNestApp(app: INestApplication, config: AppConfig): void {
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      const allowed =
        config.corsOrigins.includes(origin) ||
        /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin) ||
        /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
      callback(null, allowed);
    },
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Accept-Compression',
      'X-Content-Compression',
    ],
    exposedHeaders: [
      'X-Content-Compression',
      'X-RateLimit-Limit',
      'X-RateLimit-Remaining',
      'X-RateLimit-Reset',
    ],
  });

  app.setGlobalPrefix(config.apiPrefix.replace(/^\//, ''));
  app.use('/uploads', express.static(join(process.cwd(), config.uploadDir)));

  // Parse JSON body first so LZ4 decompression sees req.body before ValidationPipe
  app.use(express.json({ limit: '10mb' }));

  // Decompress incoming LZ4 request payloads before ValidationPipe
  app.use(
    (
      req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (
        req.headers['x-content-compression'] === 'lz4' &&
        req.body &&
        typeof req.body === 'object' &&
        typeof (req.body as { _lz4?: unknown })._lz4 === 'string'
      ) {
        try {
          req.body = decompressJsonLz4((req.body as { _lz4: string })._lz4);
        } catch {
          res.status(400).json({
            success: false,
            error: {
              code: 'INVALID_LZ4_PAYLOAD',
              message: 'Failed to decompress LZ4 request payload',
              details: [],
            },
            timestamp: new Date().toISOString(),
          });
          return;
        }
      }
      next();
    },
  );

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalInterceptors(new Lz4ResponseInterceptor(), new ResponseInterceptor());
  app.useGlobalFilters(new HttpExceptionFilter());
}
