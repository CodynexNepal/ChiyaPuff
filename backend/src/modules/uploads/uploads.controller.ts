import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Response } from 'express';
import { memoryStorage } from 'multer';
import { extname, join } from 'path';
import { createReadStream, existsSync, mkdirSync, writeFileSync } from 'fs';
import { randomUUID } from 'crypto';
import { RateLimit, SkipRateLimit } from '../../common/decorators/rate-limit.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CircuitBreakerRegistry } from '../../common/resilience/circuit-breaker';
import { loadConfig } from '../../config/env.validation';

const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const ALLOWED_FILE_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'audio/mpeg',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/wav',
  'audio/ogg',
  'audio/webm',
]);

@ApiTags('Uploads')
@Controller('uploads')
export class UploadsController {
  constructor(private readonly breakers: CircuitBreakerRegistry) {}

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @RateLimit({ name: 'image-upload', capacity: 8, refillPerSecond: 0.25, keyBy: 'user' })
  @Post('image')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: {
        fileSize: loadConfig().maxImageSizeBytes,
      },
      fileFilter: (_req, file, cb) => {
        const mime = (file.mimetype || '').toLowerCase();
        const ext = extname(file.originalname || '').toLowerCase();
        const isAllowedImageExt = ['.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif'].includes(ext);
        if (!ALLOWED_IMAGE_MIME.has(mime) && !(mime === 'application/octet-stream' && isAllowedImageExt)) {
          cb(
            new BadRequestException({
              code: 'INVALID_FILE_TYPE',
              message:
                'Only JPEG, PNG, and WebP images are allowed. Video uploads are not supported.',
            }),
            false,
          );
          return;
        }
        cb(null, true);
      },
    }),
  )
  async uploadImage(@UploadedFile() file?: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException({
        code: 'FILE_REQUIRED',
        message: 'Image file is required',
      });
    }

    const cfg = loadConfig();
    const ext = extname(file.originalname).toLowerCase() || '.jpg';
    const filename = `${randomUUID()}${ext}`;

    if (cfg.s3Endpoint && cfg.s3AccessKeyId && cfg.s3SecretAccessKey && cfg.s3Bucket) {
      const s3Breaker = this.breakers.getOrCreate({
        name: 's3-upload',
        failureThreshold: 3,
        resetTimeoutMs: 30000,
        callTimeoutMs: 10000,
      });

      const uploadedUrl = await s3Breaker.execute<string | null>(
        async () => {
          const s3 = new S3Client({
            region: cfg.s3Region,
            endpoint: cfg.s3Endpoint,
            credentials: {
              accessKeyId: cfg.s3AccessKeyId!,
              secretAccessKey: cfg.s3SecretAccessKey!,
            },
            forcePathStyle: true,
          });
          const key = `images/${filename}`;
          await s3.send(
            new PutObjectCommand({
              Bucket: cfg.s3Bucket,
              Key: key,
              Body: file.buffer,
              ContentType: file.mimetype,
            }),
          );
          return `/api/v1/uploads/images/${filename}`;
        },
        () => null, // Graceful fallback to local disk if S3 circuit opens
      );

      if (uploadedUrl) {
        return {
          filename,
          mimetype: file.mimetype,
          size: file.size,
          storage: 's3',
          url: uploadedUrl,
        };
      }
    }

    if (!existsSync(cfg.uploadDir)) {
      mkdirSync(cfg.uploadDir, { recursive: true });
    }
    writeFileSync(join(cfg.uploadDir, filename), file.buffer);

    return {
      filename,
      mimetype: file.mimetype,
      size: file.size,
      storage: 'local',
      url: join('/uploads', filename).replace(/\\/g, '/'),
    };
  }

  @SkipRateLimit()
  @Get('images/:filename')
  async getImage(@Param('filename') filename: string, @Res() res: Response) {
    return this.serveStoredObject('images', filename, res);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @RateLimit({ name: 'file-upload', capacity: 10, refillPerSecond: 0.25, keyBy: 'user' })
  @Post('file')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 15 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        if (!ALLOWED_FILE_MIME.has(file.mimetype)) {
          cb(
            new BadRequestException({
              code: 'INVALID_FILE_TYPE',
              message: 'Unsupported file type for chat attachment.',
            }),
            false,
          );
          return;
        }
        cb(null, true);
      },
    }),
  )
  async uploadFile(@UploadedFile() file?: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException({
        code: 'FILE_REQUIRED',
        message: 'File attachment is required',
      });
    }

    const cfg = loadConfig();
    const ext = extname(file.originalname || '').toLowerCase() || '.bin';
    const filename = `${randomUUID()}${ext}`;

    if (cfg.s3Endpoint && cfg.s3AccessKeyId && cfg.s3SecretAccessKey && cfg.s3Bucket) {
      const s3Breaker = this.breakers.getOrCreate({
        name: 's3-upload',
        failureThreshold: 3,
        resetTimeoutMs: 30000,
        callTimeoutMs: 10000,
      });

      const uploadedUrl = await s3Breaker.execute<string | null>(
        async () => {
          const s3 = new S3Client({
            region: cfg.s3Region,
            endpoint: cfg.s3Endpoint,
            credentials: {
              accessKeyId: cfg.s3AccessKeyId!,
              secretAccessKey: cfg.s3SecretAccessKey!,
            },
            forcePathStyle: true,
          });
          await s3.send(
            new PutObjectCommand({
              Bucket: cfg.s3Bucket,
              Key: `files/${filename}`,
              Body: file.buffer,
              ContentType: file.mimetype,
            }),
          );
          return `/api/v1/uploads/files/${filename}`;
        },
        () => null,
      );

      if (uploadedUrl) {
        return {
          filename,
          originalName: file.originalname,
          mimetype: file.mimetype,
          size: file.size,
          storage: 's3',
          url: uploadedUrl,
        };
      }
    }

    if (!existsSync(cfg.uploadDir)) {
      mkdirSync(cfg.uploadDir, { recursive: true });
    }
    writeFileSync(join(cfg.uploadDir, filename), file.buffer);

    return {
      filename,
      originalName: file.originalname,
      mimetype: file.mimetype,
      size: file.size,
      storage: 'local',
      url: join('/uploads', filename).replace(/\\/g, '/'),
    };
  }

  @SkipRateLimit()
  @Get('files/:filename')
  async getFile(@Param('filename') filename: string, @Res() res: Response) {
    return this.serveStoredObject('files', filename, res);
  }

  private async serveStoredObject(folder: 'images' | 'files', filename: string, res: Response) {
    if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
      throw new BadRequestException({ code: 'INVALID_FILENAME', message: 'Invalid filename' });
    }

    const cfg = loadConfig();
    const localPath = join(process.cwd(), cfg.uploadDir, filename);
    if (existsSync(localPath)) {
      res.setHeader('Cache-Control', 'public, max-age=31536000');
      return createReadStream(localPath).pipe(res);
    }

    if (cfg.s3Endpoint && cfg.s3AccessKeyId && cfg.s3SecretAccessKey && cfg.s3Bucket) {
      const s3Breaker = this.breakers.getOrCreate({
        name: 's3-read',
        failureThreshold: 3,
        resetTimeoutMs: 30000,
        callTimeoutMs: 10000,
      });

      const obj = await s3Breaker.execute(
        async () => {
          const s3 = new S3Client({
            region: cfg.s3Region,
            endpoint: cfg.s3Endpoint,
            credentials: {
              accessKeyId: cfg.s3AccessKeyId!,
              secretAccessKey: cfg.s3SecretAccessKey!,
            },
            forcePathStyle: true,
          });
          return s3.send(
            new GetObjectCommand({
              Bucket: cfg.s3Bucket,
              Key: `${folder}/${filename}`,
            }),
          );
        },
        () => null,
      );

      if (obj?.Body) {
        if (obj.ContentType) {
          res.setHeader('Content-Type', obj.ContentType);
        }
        res.setHeader('Cache-Control', 'public, max-age=31536000');
        const bytes = await obj.Body.transformToByteArray();
        return res.send(Buffer.from(bytes));
      }
    }

    throw new NotFoundException({ code: 'IMAGE_NOT_FOUND', message: 'File not found' });
  }
}
