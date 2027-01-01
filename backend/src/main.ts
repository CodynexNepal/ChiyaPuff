import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { configureNestApp } from './app.setup';
import { loadConfig } from './config/env.validation';

async function bootstrap() {
  const config = loadConfig();
  const app = await NestFactory.create(AppModule);

  configureNestApp(app, config);

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Cup of Tea API')
    .setDescription('One cup. Two strangers. Endless possibilities.')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document);

  await app.listen(config.port, '0.0.0.0');
  console.log(`Cup of Tea Backend listening on http://0.0.0.0:${config.port}${config.apiPrefix}`);
}

void bootstrap();
