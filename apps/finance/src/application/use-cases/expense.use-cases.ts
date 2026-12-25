import { Injectable } from '@nestjs/common';
import { Clock, IdGenerator } from '@elevage/common';
import { FeatureKey, type ExpenseCategory, type Page } from '@elevage/contracts';
import { ExpenseNotFoundError } from '../../domain/errors';
import { Expense } from '../../domain/expense.entity';
import { ExpenseRepository, PageRequest } from '../../domain/ports/ports';
import { FinanceMapper } from '../mappers';
import { FinanceAccess } from '../services/finance-access.service';
import { ExpenseView } from '../views';

export interface Caller { userId: string; bearer: string }

@Injectable()
export class RecordExpenseUseCase {
  constructor(private readonly access: FinanceAccess, private readonly expenses: ExpenseRepository, private readonly ids: IdGenerator, private readonly clock: Clock, private readonly mapper: FinanceMapper) {}
  async execute(c: Caller & { farmId: string; category: ExpenseCategory; label: string; amount: number; spentOn?: Date; note?: string | null; batchId?: string | null }): Promise<ExpenseView> {
    const farm = await this.access.owner(c.farmId, c.bearer);
    await this.access.writable(farm.ownerId, FeatureKey.Finance);
    if (c.batchId) await this.access.batch(farm, c.batchId, c.bearer);
    const now = this.clock.now();
    const e = Expense.create({ id: this.ids.next(), farmId: farm.farmId, ownerId: farm.ownerId, batchId: c.batchId, category: c.category, label: c.label, amount: c.amount, spentOn: c.spentOn ?? now, note: c.note, recordedBy: c.userId, now });
    await this.expenses.save(e);
    return this.mapper.expense(e);
  }
}

@Injectable()
export class ExpenseLoader {
  constructor(private readonly access: FinanceAccess, private readonly expenses: ExpenseRepository) {}
  async load(id: string, bearer: string) {
    const expense = await this.expenses.find(id);
    if (!expense) throw new ExpenseNotFoundError();
    const farm = await this.access.ownerOf(expense.snapshot.farmId, bearer, () => new ExpenseNotFoundError());
    return { expense, farm };
  }
}

@Injectable()
export class UpdateExpenseUseCase {
  constructor(private readonly loader: ExpenseLoader, private readonly access: FinanceAccess, private readonly expenses: ExpenseRepository, private readonly clock: Clock, private readonly mapper: FinanceMapper) {}
  async execute(c: Caller & { expenseId: string; category?: ExpenseCategory; label?: string; amount?: number; spentOn?: Date; note?: string | null; batchId?: string | null }): Promise<ExpenseView> {
    const { expense, farm } = await this.loader.load(c.expenseId, c.bearer);
    await this.access.writable(farm.ownerId, FeatureKey.Finance);
    if (c.batchId) await this.access.batch(farm, c.batchId, c.bearer);
    expense.update({ category: c.category, label: c.label, amount: c.amount, spentOn: c.spentOn, note: c.note, batchId: c.batchId }, this.clock.now());
    await this.expenses.save(expense);
    return this.mapper.expense(expense);
  }
}

@Injectable()
export class DeleteExpenseUseCase {
  constructor(private readonly loader: ExpenseLoader, private readonly access: FinanceAccess, private readonly expenses: ExpenseRepository) {}
  async execute(c: Caller & { expenseId: string }): Promise<void> {
    const { expense, farm } = await this.loader.load(c.expenseId, c.bearer);
    await this.access.writable(farm.ownerId, FeatureKey.Finance);
    expense.markDeleted(c.userId);
    await this.expenses.delete(expense);
  }
}

@Injectable()
export class ListExpensesUseCase {
  constructor(private readonly access: FinanceAccess, private readonly expenses: ExpenseRepository, private readonly mapper: FinanceMapper) {}
  async execute(c: Caller & { farmId: string; category?: string; batchId?: string; from?: Date; to?: Date; page: PageRequest }): Promise<Page<ExpenseView>> {
    await this.access.owner(c.farmId, c.bearer);
    const r = await this.expenses.search({ farmId: c.farmId, category: c.category, batchId: c.batchId, from: c.from, to: c.to }, c.page);
    return { items: r.items.map((e) => this.mapper.expense(e)), meta: r.meta };
  }
}
