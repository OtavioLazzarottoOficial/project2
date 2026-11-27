import { Injectable } from '@nestjs/common';
import type { User } from '../../enterprise/user.ts';

@Injectable()
export abstract class UsersRepository {
  abstract findById(id: string): Promise<User | null>;

  abstract findByEmail(email: string): Promise<User | null>;

  abstract findMany(): Promise<User[]>;

  abstract create(user: User): Promise<void>;

  abstract save(user: User): Promise<void>;
}
