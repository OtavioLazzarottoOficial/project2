import type { User } from '../../../domain/auth/enterprise/user.ts';

/** Nunca expõe o hash da senha. */
export class UserPresenter {
  static toHTTP(user: User) {
    return {
      id: user.id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      machine_id: user.machine_id?.toString() ?? null,
      active: user.active,
      created_at: user.created_at.toISOString(),
    };
  }
}
