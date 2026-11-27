import { beforeEach, describe, expect, it } from 'vitest';
import { FakerEncrypter } from '../../../../../test/cryphograpy/faker-encrypter.ts';
import { FakerJWT } from '../../../../../test/cryphograpy/faker-jwt.ts';
import { makeMachine } from '../../../../../test/factories/make-machine.ts';
import { makeUser } from '../../../../../test/factories/make-user.ts';
import { MachinesRepositoryInMemory } from '../../../../../test/repository-in-memory/machines-repository-in-memory.ts';
import { UsersRepositoryInMemory } from '../../../../../test/repository-in-memory/users-repository-in-memory.ts';
import { MachineNotFoundError } from '../../../production/application/errors/machine-not-found-error.ts';
import { InvalidUserError } from '../../enterprise/errors/invalid-user-error.ts';
import { EmailAlreadyInUseError } from '../errors/email-already-in-use-error.ts';
import { InvalidCredentialsError } from '../errors/invalid-credentials-error.ts';
import { AuthenticateUserUseCase } from './authenticate-user-usecase.ts';
import { CreateUserUseCase } from './create-user-usecase.ts';
import { UpdateUserUseCase } from './update-user-usecase.ts';

describe('Usuários e sessão', () => {
  let users: UsersRepositoryInMemory;
  let machines: MachinesRepositoryInMemory;
  let hasher: FakerEncrypter;

  beforeEach(() => {
    users = new UsersRepositoryInMemory();
    machines = new MachinesRepositoryInMemory();
    hasher = new FakerEncrypter();
  });

  describe('autenticar (CA-001)', () => {
    it('emite token com papel e máquina para senha correta', async () => {
      const machine = makeMachine();
      const user = makeUser({
        email: 'operador@fabrica.test',
        password_hash: 'hashed-senha-forte',
        role: 'OPERADOR',
        machine_id: machine.id,
      });

      users.items.push(user);

      const sut = new AuthenticateUserUseCase(users, hasher, new FakerJWT());
      const result = await sut.execute({
        email: ' Operador@Fabrica.test ',
        password: 'senha-forte',
      });

      expect(result.isRight()).toBe(true);

      if (result.isLeft()) {
        return;
      }

      const payload = JSON.parse(result.value.access_token.replace('jwt-', ''));

      expect(payload).toMatchObject({
        sub: user.id.toString(),
        role: 'OPERADOR',
        machine_id: machine.id.toString(),
      });
    });

    it.each([
      { password: 'errada', active: true },
      { password: 'senha-forte', active: false },
    ])(
      'nega acesso ($password, ativo=$active)',
      async ({ password, active }) => {
        users.items.push(
          makeUser({
            email: 'pcp@fabrica.test',
            password_hash: 'hashed-senha-forte',
            active,
          }),
        );

        const sut = new AuthenticateUserUseCase(users, hasher, new FakerJWT());
        const result = await sut.execute({
          email: 'pcp@fabrica.test',
          password,
        });

        expect(result.value).toBeInstanceOf(InvalidCredentialsError);
      },
    );
  });

  describe('cadastrar (RF-002)', () => {
    it('cria operador vinculado à máquina com senha em hash', async () => {
      const machine = makeMachine();

      machines.items.push(machine);

      const sut = new CreateUserUseCase(users, machines, hasher);
      const result = await sut.execute({
        name: 'João',
        email: 'joao@fabrica.test',
        password: 'senha-forte',
        role: 'OPERADOR',
        machine_id: machine.id.toString(),
      });

      expect(result.isRight()).toBe(true);
      expect(users.items[0].password_hash).toBe('hashed-senha-forte');
      expect(users.items[0].machine_id?.equals(machine.id)).toBe(true);
    });

    it.each([
      [{ role: 'OPERADOR' as const, machine_id: null }, InvalidUserError],
      [
        { role: 'OPERADOR' as const, machine_id: 'nao-existe' },
        MachineNotFoundError,
      ],
      [
        { role: 'PCP' as const, machine_id: null, password: '123' },
        InvalidUserError,
      ],
    ])(
      'rejeita dados inválidos sem gravar: %o',
      async (override, errorClass) => {
        const sut = new CreateUserUseCase(users, machines, hasher);
        const result = await sut.execute({
          name: 'Maria',
          email: 'maria@fabrica.test',
          password: 'senha-forte',
          ...override,
        });

        expect(result.value).toBeInstanceOf(errorClass);
        expect(users.items).toHaveLength(0);
      },
    );

    it('rejeita e-mail repetido (RN-010)', async () => {
      users.items.push(makeUser({ email: 'maria@fabrica.test' }));

      const sut = new CreateUserUseCase(users, machines, hasher);
      const result = await sut.execute({
        name: 'Maria',
        email: 'MARIA@fabrica.test',
        password: 'senha-forte',
        role: 'PCP',
        machine_id: null,
      });

      expect(result.value).toBeInstanceOf(EmailAlreadyInUseError);
      expect(users.items).toHaveLength(1);
    });
  });

  describe('editar (RF-002)', () => {
    it('desativa, troca para PCP (sem máquina) e redefine a senha', async () => {
      const machine = makeMachine();
      const user = makeUser({ role: 'OPERADOR', machine_id: machine.id });

      users.items.push(user);
      machines.items.push(machine);

      const sut = new UpdateUserUseCase(users, machines, hasher);
      const result = await sut.execute({
        user_id: user.id.toString(),
        name: 'Novo nome',
        role: 'PCP',
        machine_id: machine.id.toString(),
        active: false,
        password: 'outra-senha',
      });

      expect(result.isRight()).toBe(true);
      expect(user).toMatchObject({
        name: 'Novo nome',
        role: 'PCP',
        machine_id: null,
        active: false,
      });
      expect(user.password_hash).toBe('hashed-outra-senha');
    });
  });
});
