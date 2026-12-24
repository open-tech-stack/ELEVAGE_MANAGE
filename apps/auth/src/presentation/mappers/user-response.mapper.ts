import type { Page } from '@elevage/contracts';
import type { IssuedCodeResult, UserView } from '../../application/views';
import { IssuedCodeResponseDto, UserPageResponseDto } from '../dto/users-admin.dto';
import { UserResponseDto } from '../dto/auth.dto';

/** Application → réponse HTTP. On expose des champs choisis, jamais l'objet interne tel quel. */
export const UserResponseMapper = {
  toDto(v: UserView): UserResponseDto { return Object.assign(new UserResponseDto(), v); },
  toIssued(r: IssuedCodeResult): IssuedCodeResponseDto { return Object.assign(new IssuedCodeResponseDto(), { user: UserResponseMapper.toDto(r.user), code: r.code }); },
  toPage(p: Page<UserView>): UserPageResponseDto { return Object.assign(new UserPageResponseDto(), { items: p.items.map(UserResponseMapper.toDto), meta: p.meta }); },
};
