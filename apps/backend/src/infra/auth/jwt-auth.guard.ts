import {
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import type { UserRole } from '../../domain/auth/enterprise/user.ts';
import type { UserPayload } from './jwt.strategy.ts';
import { IS_PUBLIC_KEY } from './public.ts';
import { ROLES_KEY } from './roles.ts';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(@Inject(Reflector) private reflector: Reflector) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    const isPublic = this.reflector.getAllAndOverride<boolean>(
      IS_PUBLIC_KEY,
      targets,
    );

    if (isPublic) {
      return true;
    }

    const authenticated = await (super.canActivate(
      context,
    ) as Promise<boolean>);

    if (!authenticated) {
      return false;
    }

    const roles = this.reflector.getAllAndOverride<UserRole[] | undefined>(
      ROLES_KEY,
      targets,
    );

    if (!roles) {
      return true;
    }

    const { user } = context.switchToHttp().getRequest<{ user: UserPayload }>();

    if (!roles.includes(user.role)) {
      throw new ForbiddenException(
        'Seu perfil não tem acesso a esta operação.',
      );
    }

    return true;
  }
}
