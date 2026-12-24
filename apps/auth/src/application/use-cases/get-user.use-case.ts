import { Injectable } from '@nestjs/common';
import { UserNotFoundError } from '../../domain/errors';
import { UserRepository } from '../../domain/ports/user.repository';
import { UserViewMapper } from '../mappers/user-view.mapper';
import { UserView } from '../views';

@Injectable()
export class GetUserUseCase {
  constructor(private readonly users: UserRepository, private readonly mapper: UserViewMapper) {}
  async execute(id: string): Promise<UserView> {
    const user = await this.users.findById(id);
    if (!user) throw new UserNotFoundError();
    return this.mapper.toView(user);
  }
}
