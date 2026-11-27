import { UsersRepository } from '../../src/domain/auth/application/repositories/users-repository.ts';
import type { User } from '../../src/domain/auth/enterprise/user.ts';

export class UsersRepositoryInMemory implements UsersRepository {
  items: User[] = [];

  async findById(id: string): Promise<User | null> {
    return this.items.find((item) => item.id.toString() === id) ?? null;
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.items.find((item) => item.email === email) ?? null;
  }

  async findMany(): Promise<User[]> {
    return [...this.items];
  }

  async create(user: User): Promise<void> {
    this.items.push(user);
  }

  async save(user: User): Promise<void> {
    const index = this.items.findIndex((item) => item.equals(user));

    this.items[index] = user;
  }
}
