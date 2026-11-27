import { Injectable } from '@nestjs/common';
import { left, right, type Either } from '../../../../core/either.ts';
import type { User } from '../../enterprise/user.ts';
import { UserNotFoundError } from '../errors/user-not-found-error.ts';
import { UsersRepository } from '../repositories/users-repository.ts';

export interface FetchProfileUseCaseRequest {
  user_id: string;
}

export type FetchProfileUseCaseResponse = Either<
  UserNotFoundError,
  { user: User }
>;

/** Dados do usuário logado; usuário desativado é tratado como inexistente. */
@Injectable()
export class FetchProfileUseCase {
  constructor(private readonly usersRepository: UsersRepository) {}

  async execute(
    request: FetchProfileUseCaseRequest,
  ): Promise<FetchProfileUseCaseResponse> {
    const user = await this.usersRepository.findById(request.user_id);

    if (!user || !user.active) {
      return left(new UserNotFoundError());
    }

    return right({ user });
  }
}
