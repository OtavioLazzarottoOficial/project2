import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import z from 'zod';
import { CreateUserUseCase } from '../../../domain/auth/application/usecases/create-user-usecase.ts';
import { FetchProfileUseCase } from '../../../domain/auth/application/usecases/fetch-profile-usecase.ts';
import { ListUsersUseCase } from '../../../domain/auth/application/usecases/list-users-usecase.ts';
import { UpdateUserUseCase } from '../../../domain/auth/application/usecases/update-user-usecase.ts';
import { CurrentUser } from '../../auth/current-user-decorator.ts';
import type { UserPayload } from '../../auth/jwt.strategy.ts';
import { Roles } from '../../auth/roles.ts';
import { toHttpException } from '../errors/to-http-exception.ts';
import { ZodValidationPipe } from '../pipes/zod-validation-pipe.ts';
import { UserPresenter } from '../presenters/user-presenter.ts';

const createUserBodySchema = z.object({
  name: z.string(),
  email: z.string(),
  password: z.string(),
  role: z.enum(['PCP', 'OPERADOR']),
  machine_id: z.uuid().nullable().default(null),
});

const updateUserBodySchema = z.object({
  name: z.string(),
  role: z.enum(['PCP', 'OPERADOR']),
  machine_id: z.uuid().nullable().default(null),
  active: z.boolean(),
  password: z.string().optional(),
});

const idParamSchema = z.uuid();

type CreateUserBody = z.infer<typeof createUserBodySchema>;
type UpdateUserBody = z.infer<typeof updateUserBodySchema>;

@Controller()
export class UsersController {
  constructor(
    private readonly fetchProfile: FetchProfileUseCase,
    private readonly listUsers: ListUsersUseCase,
    private readonly createUser: CreateUserUseCase,
    private readonly updateUser: UpdateUserUseCase,
  ) {}

  @Get('me')
  async me(@CurrentUser() current: UserPayload) {
    const result = await this.fetchProfile.execute({ user_id: current.sub });

    if (result.isLeft()) {
      throw toHttpException(result.value);
    }

    return { user: UserPresenter.toHTTP(result.value.user) };
  }

  @Get('users')
  @Roles('PCP')
  async list() {
    const result = await this.listUsers.execute();

    if (result.isLeft()) {
      throw new Error('Falha inesperada ao listar usuários.');
    }

    return {
      users: result.value.users.map((user) => UserPresenter.toHTTP(user)),
    };
  }

  @Post('users')
  @Roles('PCP')
  async create(
    @Body(new ZodValidationPipe(createUserBodySchema)) body: CreateUserBody,
  ) {
    const result = await this.createUser.execute(body);

    if (result.isLeft()) {
      throw toHttpException(result.value);
    }

    return { user: UserPresenter.toHTTP(result.value.user) };
  }

  @Put('users/:id')
  @Roles('PCP')
  async update(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @Body(new ZodValidationPipe(updateUserBodySchema)) body: UpdateUserBody,
  ) {
    const result = await this.updateUser.execute({ user_id: id, ...body });

    if (result.isLeft()) {
      throw toHttpException(result.value);
    }

    return { user: UserPresenter.toHTTP(result.value.user) };
  }
}
