export interface LoginPolicy {
  maxAttempts: number;
  lockMinutes: number;
  codeLength: number;
  accessTtlSeconds: number;
  refreshTtlDays: number;
}
export const LOGIN_POLICY = Symbol('LOGIN_POLICY');
