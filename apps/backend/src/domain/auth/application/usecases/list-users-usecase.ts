import { Injectable } from '@nestjs/common';
import { right, type Either } from '../../../../core/either.ts';
import type { User } from '../../enterprise/user.ts';
import { UsersRepository } from '../repositories/users-repository.ts';

export type ListUsersUseCaseResponse = Either<null, { users: User[] }>;

@Injectable()
export class ListUsersUseCase {
  constructor(private readonly usersRepository: UsersRepository) {}

  async execute(): Promise<ListUsersUseCaseResponse> {
    const users = await this.usersRepository.findMany();

    return right({ users });
  }
}
