import { Injectable } from '@nestjs/common';
import { Clock, ValidationError } from '@elevage/common';
import { GuideNotFoundError } from '../../domain/errors';
import { GuideRepository, ProgressRepository } from '../../domain/ports/ports';

export interface ProgressView { guideId: string; read: true; score: number | null; readAt: string }
const view = (r: { guideId: string; score: number | null; readAt: Date }): ProgressView => ({ guideId: r.guideId, read: true, score: r.score, readAt: r.readAt.toISOString() });

@Injectable()
export class ListMyProgressUseCase {
  constructor(private readonly progress: ProgressRepository) {}
  async execute(userId: string): Promise<ProgressView[]> { return (await this.progress.mine(userId)).map(view); }
}

/** Un guide lu (et son score de quiz) est retenu pour l'utilisateur, d'où qu'il se connecte. Un guide non publié n'existe pas pour lui. */
@Injectable()
export class RecordProgressUseCase {
  constructor(private readonly progress: ProgressRepository, private readonly guides: GuideRepository, private readonly clock: Clock) {}
  async execute(c: { userId: string; guideId: string; score?: number }): Promise<ProgressView> {
    if (c.score !== undefined && (!Number.isInteger(c.score) || c.score < 0 || c.score > 100)) throw new ValidationError('Le score est un entier de 0 à 100');
    const g = await this.guides.find(c.guideId);
    if (!g || !g.isPublished) throw new GuideNotFoundError();
    return view(await this.progress.record(c.userId, c.guideId, c.score, this.clock.now()));
  }
}
