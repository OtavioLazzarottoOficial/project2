import { Injectable } from '@nestjs/common';
import { left, right, type Either } from '../../../../core/either.ts';
import { UniqueEntityID } from '../../../../core/entities/unique-entity-id.ts';
import { UsersRepository } from '../../../auth/application/repositories/users-repository.ts';
import { DayNote, type DayNoteContent } from '../../enterprise/day-note.ts';
import type { InvalidDayNoteError } from '../../enterprise/errors/invalid-day-note-error.ts';
import type { CalendarDate } from '../../enterprise/object-values/calendar-date.ts';
import { DayNoteNotFoundError } from '../errors/day-note-not-found-error.ts';
import { MachineNotFoundError } from '../errors/machine-not-found-error.ts';
import { NotAllowedError } from '../errors/not-allowed-error.ts';
import { DayNotesRepository } from '../repositories/day-notes-repository.ts';
import { MachinesRepository } from '../repositories/machines-repository.ts';
import { canAccessMachine, type Requester } from '../requester.ts';

/** Observações dos dias de uma máquina. */
@Injectable()
export class ListDayNotesUseCase {
  constructor(
    private readonly machinesRepository: MachinesRepository,
    private readonly dayNotesRepository: DayNotesRepository,
  ) {}

  async execute(request: {
    machine_id: string;
    requester: Requester;
  }): Promise<
    Either<MachineNotFoundError | NotAllowedError, { notes: DayNote[] }>
  > {
    if (!canAccessMachine(request.requester, request.machine_id)) {
      return left(new NotAllowedError());
    }

    const machine = await this.machinesRepository.findById(request.machine_id);

    if (!machine) return left(new MachineNotFoundError());

    return right({
      notes: await this.dayNotesRepository.findManyByMachine(
        machine.id.toString(),
      ),
    });
  }
}

/** PCP (ou o operador da máquina) escreve uma observação sobre o dia. */
@Injectable()
export class CreateDayNoteUseCase {
  constructor(
    private readonly machinesRepository: MachinesRepository,
    private readonly dayNotesRepository: DayNotesRepository,
    private readonly usersRepository: UsersRepository,
  ) {}

  async execute(
    request: DayNoteContent & {
      machine_id: string;
      date: CalendarDate;
      requester: Requester;
    },
  ): Promise<
    Either<
      MachineNotFoundError | NotAllowedError | InvalidDayNoteError,
      { note: DayNote }
    >
  > {
    if (!canAccessMachine(request.requester, request.machine_id)) {
      return left(new NotAllowedError());
    }

    const machine = await this.machinesRepository.findById(request.machine_id);

    if (!machine) return left(new MachineNotFoundError());

    const author = await this.usersRepository.findById(
      request.requester.user_id,
    );
    const result = DayNote.create({
      machine_id: machine.id,
      date: request.date,
      kind: request.kind,
      text: request.text,
      order_ids: request.order_ids,
      author_id: new UniqueEntityID(request.requester.user_id),
      author_name: author?.name ?? 'Usuário',
    });

    if (result.isLeft()) return left(result.value);

    await this.dayNotesRepository.save(result.value);

    return right({ note: result.value });
  }
}

/** Quem escreveu, ou o PCP, pode corrigir ou apagar a observação. */
function canChange(note: DayNote, requester: Requester) {
  return (
    requester.role === 'PCP' || note.author_id.toString() === requester.user_id
  );
}

@Injectable()
export class UpdateDayNoteUseCase {
  constructor(private readonly dayNotesRepository: DayNotesRepository) {}

  async execute(
    request: DayNoteContent & { id: string; requester: Requester },
  ): Promise<
    Either<
      DayNoteNotFoundError | NotAllowedError | InvalidDayNoteError,
      { note: DayNote }
    >
  > {
    const note = await this.dayNotesRepository.findById(request.id);

    if (!note) return left(new DayNoteNotFoundError());
    if (!canChange(note, request.requester)) return left(new NotAllowedError());

    const result = note.update(request);

    if (result.isLeft()) return left(result.value);

    await this.dayNotesRepository.save(note);

    return right({ note });
  }
}

@Injectable()
export class DeleteDayNoteUseCase {
  constructor(private readonly dayNotesRepository: DayNotesRepository) {}

  async execute(request: {
    id: string;
    requester: Requester;
  }): Promise<Either<DayNoteNotFoundError | NotAllowedError, null>> {
    const note = await this.dayNotesRepository.findById(request.id);

    if (!note) return left(new DayNoteNotFoundError());
    if (!canChange(note, request.requester)) return left(new NotAllowedError());

    await this.dayNotesRepository.delete(request.id);

    return right(null);
  }
}
