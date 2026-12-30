import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import * as express from 'express';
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
    })();
  }
  return cachedAppPromise;
}

export default async function handler(
  req: express.Request,
  res: express.Response,
): Promise<void> {
  const app = await getExpressApp();
  app(req, res);
}
