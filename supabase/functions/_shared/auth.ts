import { z } from 'zod';

export const passwordSchema = z.string().refine(
  (password) => Array.from(password).length >= 16 && new TextEncoder().encode(password).length <= 72,
  'Usa al menos 16 caracteres y un máximo de 72 bytes.',
);

export const loginSchema = z.strictObject({
  username: z.string().trim().toLowerCase().min(1).max(64),
  password: passwordSchema,
  captchaToken: z.string().min(1).max(2048),
});
