const dotenv = require('dotenv');
const { z } = require('zod');

dotenv.config();

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  AADHAAR_ENCRYPTION_KEY: z.string().regex(/^[a-fA-F0-9]{64}$/, 'AADHAAR_ENCRYPTION_KEY must be 64 hex characters'),
  ACCESS_TOKEN_TTL: z.string().default('15m'), REFRESH_TOKEN_TTL: z.string().default('30d'),
  OTP_TTL_MINUTES: z.coerce.number().positive().default(5), OTP_PROVIDER: z.enum(['mock', 'sms']).default('mock'),
  DEV_OTP_CODE: z.string().regex(/^\d{6}$/).default('123456'), CORS_ORIGINS: z.string().default('*'),
  SMTP_HOST: z.string().optional(), SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z.enum(['true', 'false']).default('false'), SMTP_USER: z.string().optional(), SMTP_PASS: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
  MAX_UPLOAD_MB: z.coerce.number().positive().default(5),
  ADMIN_API_KEY: z.string().optional()
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const env = parsed.data;
if (env.NODE_ENV === 'production' && env.OTP_PROVIDER === 'mock') {
  console.error('OTP_PROVIDER=mock is not allowed in production. Configure a real SMS provider.');
  process.exit(1);
}
module.exports = env;
