import { z } from 'zod';
import { baseEnvSchema, env } from '@elevage/common';

export const billingEnvSchema = baseEnvSchema.extend({
  BILLING_PORT: env.int(3002, 1),
  BILLING_DATABASE_URL: z.string().min(1, 'adresse PostgreSQL du service (avec ?schema=billing)'),
  /** Clé partagée entre services pour les routes /internal (jamais exposées par la passerelle). */
  INTERNAL_API_KEY: z.string().min(16, 'clé de service à service (16 caractères minimum)'),
  DEFAULT_COUNTRY_CODE: z.string().regex(/^\d{1,3}$/).default('226'),
  PHONE_NATIONAL_LENGTH: env.int(8, 6),
  /** Rappel avant la fin de l'abonnement. */
  EXPIRING_NOTICE_DAYS: env.int(15, 1),
  /** Durée d'un mois d'abonnement. */
  DAYS_PER_MONTH: env.int(30, 1),
  MAX_MONTHS_PER_PAYMENT: env.int(12, 1),
  /** Intervalle du contrôle des échéances ; 0 = désactivé (tests). */
  EXPIRY_SCAN_INTERVAL_MS: env.int(3_600_000, 0),
  OUTBOX_INTERVAL_MS: env.int(1000, 0),
  /** Plans et moyen de paiement de départ, créés s'ils n'existent pas. */
  SEED_DEFAULT_PLANS: env.bool(true),
  ORANGE_MONEY_MERCHANT_NUMBER: z.string().default('65033742'),
  ORANGE_MONEY_USSD_TEMPLATE: z.string().default('*144*10*{merchant}*{amount}#'),
});
export type BillingConfig = z.infer<typeof billingEnvSchema>;
export const BILLING_CONFIG = Symbol('BILLING_CONFIG');
