import { Injectable } from '@nestjs/common';
import type { Page } from '@elevage/contracts';
import { PageRequest, UserFilter, UserRepository } from '../../domain/ports/user.repository';
import { UserViewMapper } from '../mappers/user-view.mapper';
import { UserView } from '../views';

@Injectable()
export class ListUsersUseCase {
  constructor(private readonly users: UserRepository, private readonly mapper: UserViewMapper) {}
  async execute(filter: UserFilter, page: PageRequest): Promise<Page<UserView>> {
    const result = await this.users.search(filter, page);
    return { items: result.items.map((u) => this.mapper.toView(u)), meta: result.meta };
  }
}
