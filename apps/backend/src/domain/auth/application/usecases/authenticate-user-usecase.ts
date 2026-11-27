import { Injectable } from '@nestjs/common';
import { left, right, type Either } from '../../../../core/either.ts';
import { Encrypter } from '../crypthograpy/encrypter.ts';
import { HashComparer } from '../crypthograpy/hash-comparer.ts';
import { InvalidCredentialsError } from '../errors/invalid-credentials-error.ts';
import { UsersRepository } from '../repositories/users-repository.ts';
import { User } from '../../enterprise/user.ts';

export interface AuthenticateUserUseCaseRequest {
  email: string;
  password: string;
}

export type AuthenticateUserUseCaseResponse = Either<
  InvalidCredentialsError,
  { access_token: string }
>;

/** RF-001: login por e-mail e senha; o token carrega papel e máquina. */
@Injectable()
export class AuthenticateUserUseCase {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly hashComparer: HashComparer,
    private readonly encrypter: Encrypter,
  ) {}

  async execute(
    request: AuthenticateUserUseCaseRequest,
  ): Promise<AuthenticateUserUseCaseResponse> {
    const user = await this.usersRepository.findByEmail(
      User.normalizeEmail(request.email),
    );

    if (!user || !user.active) {
      return left(new InvalidCredentialsError());
    }

    const passwordMatches = await this.hashComparer.compare(
      request.password,
      user.password_hash,
    );

    if (!passwordMatches) {
      return left(new InvalidCredentialsError());
    }

    const access_token = await this.encrypter.encrypty({
      sub: user.id.toString(),
      name: user.name,
      role: user.role,
      machine_id: user.machine_id?.toString() ?? null,
    });

    return right({ access_token });
  }
}
