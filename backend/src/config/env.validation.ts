export interface AppConfig {
  nodeEnv: string;
  port: number;
  apiPrefix: string;
  corsOrigins: string[];
  databaseUrl: string;
  redisUrl?: string;
  jwtAccessSecret: string;
  jwtRefreshSecret: string;
  jwtAccessExpiresIn: string;
  jwtRefreshExpiresIn: string;
  uploadDir: string;
  maxImageSizeBytes: number;
  s3Endpoint?: string;
  s3AccessKeyId?: string;
  s3SecretAccessKey?: string;
  s3Region: string;
  s3Bucket?: string;
  firebaseServiceAccountJson?: string;
}

export function loadConfig(): AppConfig {
  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    port: parseInt(process.env.PORT || '4000', 10),
    apiPrefix: process.env.API_PREFIX || '/api/v1',
    corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:8081')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    databaseUrl: process.env.DATABASE_URL || '',
    redisUrl: process.env.REDIS_URL || undefined,
    jwtAccessSecret:
      process.env.JWT_ACCESS_SECRET || 'dev-access-secret-change-in-production-32chars',
    jwtRefreshSecret:
      process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret-change-in-production-32chars',
    jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
    uploadDir: process.env.UPLOAD_DIR || './uploads',
    maxImageSizeBytes: parseInt(process.env.MAX_IMAGE_SIZE_BYTES || '5242880', 10),
    s3Endpoint: process.env.AWS_ENDPOINT_URL_S3 || undefined,
    s3AccessKeyId: process.env.AWS_ACCESS_KEY_ID || undefined,
    s3SecretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || undefined,
    s3Region: process.env.AWS_REGION || 'us-east-2',
    s3Bucket: process.env.S3_BUCKET || undefined,
    firebaseServiceAccountJson: process.env.FIREBASE_SERVICE_ACCOUNT_JSON || undefined,
  };
}
