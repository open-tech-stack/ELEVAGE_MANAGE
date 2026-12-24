export interface LoginEventRecord { userId: string | null; phone: string; success: boolean; reason?: string; ip: string | null; at: Date }
export abstract class LoginEventRepository { abstract record(e: LoginEventRecord): Promise<void> }
