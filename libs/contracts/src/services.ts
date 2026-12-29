/** Noms logiques des services : utilisés par la découverte, la passerelle et les journaux. */
export const ServiceName = {
  Gateway: 'gateway',
  Auth: 'auth',
  Farms: 'farms',
  Tasks: 'tasks',
  Health: 'health',
  Finance: 'finance',
  Content: 'content',
  Billing: 'billing',
  Notifications: 'notifications',
  AiGateway: 'ai-gateway',
  Analytics: 'analytics',
  Media: 'media',
  Production: 'production',
} as const;
export type ServiceName = (typeof ServiceName)[keyof typeof ServiceName];
