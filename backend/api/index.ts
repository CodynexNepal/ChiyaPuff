import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import express = require('express');
import { AppModule } from '../src/app.module';
import { configureNestApp } from '../src/app.setup';
import { loadConfig } from '../src/config/env.validation';

const server = express();
let cachedAppPromise: Promise<express.Express> | null = null;

async function getExpressApp(): Promise<express.Express> {
  if (!cachedAppPromise) {
    cachedAppPromise = (async () => {
      const config = loadConfig();
      const app = await NestFactory.create(AppModule, new ExpressAdapter(server), {
        logger: ['error', 'warn'],
      });
      configureNestApp(app, config);
      await app.init();
      return server;
    })().catch((err) => {
      cachedAppPromise = null;
      throw err;
    });
  }
  return cachedAppPromise;
}

export default async function handler(
  req: express.Request,
  res: express.Response,
): Promise<void> {
  if (req.url === '/' || req.url === '') {
    res.status(200).json({
      service: 'chiya-puff-backend',
      status: 'ok',
      health: '/api/v1/health',
    });
    return;
  }

  try {
    const app = await getExpressApp();
    app(req, res);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server initialization failed';
    console.error('[Vercel Handler Error]', err);
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_INIT_ERROR',
        message,
      },
    });
  }
}
