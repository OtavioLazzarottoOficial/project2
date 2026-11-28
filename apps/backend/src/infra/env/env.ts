import z from 'zod';

export const envSchema = z.object({
  DATABASE_URL: z.url(),
  PORT: z.coerce.number().optional().default(3000),
  JWT_PRIVATE_KEY: z.string(),
  JWT_PUBLIC_KEY: z.string(),
  CORS_ORIGINS: z.string().optional().default('*'),
  FACTORY_TIMEZONE: z.string().optional().default('America/Sao_Paulo'),
  /** Horas de trabalho por dia útil (segunda a sexta) usadas no plano diário. */
  FACTORY_DAILY_HOURS: z.coerce
    .number()
    .positive()
    .max(24)
    .optional()
    .default(8.8),
  /** Produtividade considerada no plano diário, em % das horas (80 = 80%). */
  FACTORY_EFFICIENCY_PERCENT: z.coerce
    .number()
    .positive()
    .max(100)
    .optional()
    .default(80),
});

export type Env = z.infer<typeof envSchema>;
