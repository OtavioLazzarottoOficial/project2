import { Injectable } from '@nestjs/common';
import { left, right, type Either } from '../../../../core/either.ts';
import { UniqueEntityID } from '../../../../core/entities/unique-entity-id.ts';
import { MachineNotFoundError } from '../../../production/application/errors/machine-not-found-error.ts';
import { MachinesRepository } from '../../../production/application/repositories/machines-repository.ts';
import type { InvalidUserError } from '../../enterprise/errors/invalid-user-error.ts';
import type { User, UserRole } from '../../enterprise/user.ts';
import { HashGenerator } from '../crypthograpy/hash-generator.ts';
import { UserNotFoundError } from '../errors/user-not-found-error.ts';
import { UsersRepository } from '../repositories/users-repository.ts';
import { validatePassword } from './password-policy.ts';

export interface UpdateUserUseCaseRequest {
  user_id: string;
  name: string;
  role: UserRole;
  machine_id: string | null;
  active: boolean;
  /** Opcional: quando informada, redefine a senha. */
  password?: string;
}

export type UpdateUserUseCaseResponse = Either<
  UserNotFoundError | InvalidUserError | MachineNotFoundError,
  { user: User }
>;

/** RF-002: PCP edita, troca papel/máquina, redefine senha ou desativa. */
@Injectable()
export class UpdateUserUseCase {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly machinesRepository: MachinesRepository,
    private readonly hashGenerator: HashGenerator,
  ) {}

  async execute(
    request: UpdateUserUseCaseRequest,
  ): Promise<UpdateUserUseCaseResponse> {
    const user = await this.usersRepository.findById(request.user_id);

    if (!user) {
      return left(new UserNotFoundError());
    }

    if (request.password !== undefined) {
      const passwordError = validatePassword(request.password);

      if (passwordError) {
        return left(passwordError);
      }
    }

    const machineId =
      request.role === 'OPERADOR' && request.machine_id
        ? request.machine_id
        : null;

    if (machineId && !(await this.machinesRepository.findById(machineId))) {
      return left(new MachineNotFoundError());
    }

    const updateResult = user.updateProfile({
      name: request.name,
      role: request.role,
      machine_id: machineId ? new UniqueEntityID(machineId) : null,
      active: request.active,
    });

    if (updateResult.isLeft()) {
      return left(updateResult.value);
    }

    if (request.password !== undefined) {
      user.changePasswordHash(await this.hashGenerator.hash(request.password));
    }

    await this.usersRepository.save(user);

    return right({ user });
  }
}
