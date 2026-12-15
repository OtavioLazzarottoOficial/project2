import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import z from 'zod';
import {
  CreateDayNoteUseCase,
  DeleteDayNoteUseCase,
  ListDayNotesUseCase,
  UpdateDayNoteUseCase,
} from '../../../domain/production/application/usecases/day-notes-usecases.ts';
import type { DayNote } from '../../../domain/production/enterprise/day-note.ts';
import { CurrentUser } from '../../auth/current-user-decorator.ts';
import type { UserPayload } from '../../auth/jwt.strategy.ts';
import { toHttpException } from '../errors/to-http-exception.ts';
import { ZodValidationPipe } from '../pipes/zod-validation-pipe.ts';

const idParamSchema = z.uuid();
const contentSchema = z.object({
  kind: z.enum(['FALTA', 'SOBRA', 'OBS']),
  text: z.string().trim().min(1).max(2000),
  order_ids: z.array(z.uuid()).max(200).default([]),
});
const createSchema = contentSchema.extend({ date: z.iso.date() });

type ContentBody = z.infer<typeof contentSchema>;
type CreateBody = z.infer<typeof createSchema>;

const requesterOf = (current: UserPayload) => ({
  user_id: current.sub,
  role: current.role,
  machine_id: current.machine_id,
});

function present(note: DayNote) {
  return {
    id: note.id.toString(),
    machine_id: note.machine_id.toString(),
    date: note.date,
    kind: note.kind,
    text: note.text,
    order_ids: note.order_ids,
    author_id: note.author_id.toString(),
    author_name: note.author_name,
    created_at: note.created_at.toISOString(),
    updated_at: note.updated_at?.toISOString() ?? null,
  };
}

/** Observações sobre o sequenciamento de cada dia, por máquina. */
@Controller()
export class DayNotesController {
  constructor(
    private readonly listNotes: ListDayNotesUseCase,
    private readonly createNote: CreateDayNoteUseCase,
    private readonly updateNote: UpdateDayNoteUseCase,
    private readonly deleteNote: DeleteDayNoteUseCase,
  ) {}

  @Get('machines/:id/day-notes')
  async list(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @CurrentUser() current: UserPayload,
  ) {
    const result = await this.listNotes.execute({
      machine_id: id,
      requester: requesterOf(current),
    });

    if (result.isLeft()) throw toHttpException(result.value);

    return { notes: result.value.notes.map((note) => present(note)) };
  }

  @Post('machines/:id/day-notes')
  async create(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @Body(new ZodValidationPipe(createSchema)) body: CreateBody,
    @CurrentUser() current: UserPayload,
  ) {
    const result = await this.createNote.execute({
      ...body,
      machine_id: id,
      requester: requesterOf(current),
    });

    if (result.isLeft()) throw toHttpException(result.value);

    return { note: present(result.value.note) };
  }

  @Put('day-notes/:id')
  async update(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @Body(new ZodValidationPipe(contentSchema)) body: ContentBody,
    @CurrentUser() current: UserPayload,
  ) {
    const result = await this.updateNote.execute({
      ...body,
      id,
      requester: requesterOf(current),
    });

    if (result.isLeft()) throw toHttpException(result.value);

    return { note: present(result.value.note) };
  }

  @Delete('day-notes/:id')
  async remove(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @CurrentUser() current: UserPayload,
  ) {
    const result = await this.deleteNote.execute({
      id,
      requester: requesterOf(current),
    });

    if (result.isLeft()) throw toHttpException(result.value);

    return { deleted: true };
  }
}
