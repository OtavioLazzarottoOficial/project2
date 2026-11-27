import { Injectable } from '@nestjs/common';
import { left, right, type Either } from '../../../../core/either.ts';
import { UniqueEntityID } from '../../../../core/entities/unique-entity-id.ts';
import { MachineNotFoundError } from '../../../production/application/errors/machine-not-found-error.ts';
import { MachinesRepository } from '../../../production/application/repositories/machines-repository.ts';
import { InvalidUserError } from '../../enterprise/errors/invalid-user-error.ts';
import { User, type UserRole } from '../../enterprise/user.ts';
import { HashGenerator } from '../crypthograpy/hash-generator.ts';
import { EmailAlreadyInUseError } from '../errors/email-already-in-use-error.ts';
import { UsersRepository } from '../repositories/users-repository.ts';
import { validatePassword } from './password-policy.ts';

export interface CreateUserUseCaseRequest {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  machine_id: string | null;
}

export type CreateUserUseCaseResponse = Either<
  InvalidUserError | EmailAlreadyInUseError | MachineNotFoundError,
  { user: User }
>;

/** RF-002: PCP cadastra usuários (RN-010). */
@Injectable()
export class CreateUserUseCase {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly machinesRepository: MachinesRepository,
    private readonly hashGenerator: HashGenerator,
  ) {}

  async execute(
    request: CreateUserUseCaseRequest,
  ): Promise<CreateUserUseCaseResponse> {
    const passwordError = validatePassword(request.password);

    if (passwordError) {
      return left(passwordError);
    }

    const machineId =
      request.role === 'OPERADOR' && request.machine_id
        ? request.machine_id
        : null;

    if (machineId && !(await this.machinesRepository.findById(machineId))) {
      return left(new MachineNotFoundError());
    }

    const userResult = User.create({
      name: request.name,
      email: request.email,
      role: request.role,
      machine_id: machineId ? new UniqueEntityID(machineId) : null,
      password_hash: 'pending',
    });

    if (userResult.isLeft()) {
      return left(userResult.value);
    }

    const user = userResult.value;

    if (await this.usersRepository.findByEmail(user.email)) {
      return left(new EmailAlreadyInUseError());
    }

    user.changePasswordHash(await this.hashGenerator.hash(request.password));

    await this.usersRepository.create(user);

    return right({ user });
  }
}
