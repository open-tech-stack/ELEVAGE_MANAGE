import { Injectable } from '@nestjs/common';
import { TxContext, UnitOfWork } from '../../domain/ports/repositories';
import type { Prisma } from '../prisma/generated/client';
import { PrismaService } from '../prisma/prisma.service';

export type Db = Prisma.TransactionClient;

@Injectable()
export class PrismaUnitOfWork extends UnitOfWork {
  constructor(private readonly prisma: PrismaService) { super(); }
  run<T>(work: (tx: TxContext) => Promise<T>): Promise<T> { return this.prisma.$transaction((tx) => work(tx)); }
}
