import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '../../domain/auth/enterprise/user.ts';

export const ROLES_KEY = 'roles';

/** Restringe a rota aos papéis informados (verificado pelo JwtAuthGuard). */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
