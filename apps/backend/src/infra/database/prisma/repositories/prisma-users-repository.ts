import { Inject, Injectable } from '@nestjs/common';
import { UsersRepository } from '../../../../domain/auth/application/repositories/users-repository.ts';
import type { User } from '../../../../domain/auth/enterprise/user.ts';
import { PrismaUserMapper } from '../mappers/prisma-user-mapper.ts';
import { PrismaService } from '../prisma.service.ts';

@Injectable()
export class PrismaUsersRepository implements UsersRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<User | null> {
    const raw = await this.prisma.user.findUnique({ where: { id } });

    return raw ? PrismaUserMapper.toDomain(raw) : null;
  }

  async findByEmail(email: string): Promise<User | null> {
    const raw = await this.prisma.user.findUnique({ where: { email } });

    return raw ? PrismaUserMapper.toDomain(raw) : null;
  }

  async findMany(): Promise<User[]> {
    const raws = await this.prisma.user.findMany({ orderBy: { name: 'asc' } });

    return raws.map((raw) => PrismaUserMapper.toDomain(raw));
  }

  async create(user: User): Promise<void> {
    await this.prisma.user.create({ data: PrismaUserMapper.toPrisma(user) });
  }

  async save(user: User): Promise<void> {
    const { id, ...data } = PrismaUserMapper.toPrisma(user);

    await this.prisma.user.update({ where: { id }, data });
  }
}
