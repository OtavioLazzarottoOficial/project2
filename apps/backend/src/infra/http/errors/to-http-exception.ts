import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { EmailAlreadyInUseError } from '../../../domain/auth/application/errors/email-already-in-use-error.ts';
import { InvalidCredentialsError } from '../../../domain/auth/application/errors/invalid-credentials-error.ts';
import { UserNotFoundError } from '../../../domain/auth/application/errors/user-not-found-error.ts';
import { InvalidUserError } from '../../../domain/auth/enterprise/errors/invalid-user-error.ts';
import { ImportedFileNotFoundError } from '../../../domain/production/application/errors/imported-file-not-found-error.ts';
import { ImportValidationError } from '../../../domain/production/application/errors/import-validation-error.ts';
import { InvalidPeriodError } from '../../../domain/production/application/errors/invalid-period-error.ts';
import { InvalidPositionError } from '../../../domain/production/application/errors/invalid-position-error.ts';
import { MachineNameAlreadyInUseError } from '../../../domain/production/application/errors/machine-name-already-in-use-error.ts';
import { MachineNotFoundError } from '../../../domain/production/application/errors/machine-not-found-error.ts';
import { OrderNumberAlreadyInUseError } from '../../../domain/production/application/errors/order-number-already-in-use-error.ts';
import { ProductCodeAlreadyInUseError } from '../../../domain/production/application/errors/product-code-already-in-use-error.ts';
import { ProductNotFoundError } from '../../../domain/production/application/errors/product-not-found-error.ts';
import { InvalidProductError } from '../../../domain/production/enterprise/errors/invalid-product-error.ts';
import { DayNoteNotFoundError } from '../../../domain/production/application/errors/day-note-not-found-error.ts';
import { InvalidDayNoteError } from '../../../domain/production/enterprise/errors/invalid-day-note-error.ts';
import { ProcessTimeNotFoundError } from '../../../domain/production/application/errors/process-time-not-found-error.ts';
import { InvalidProcessTimeError } from '../../../domain/production/enterprise/errors/invalid-process-time-error.ts';
import { InvalidProductionOrderError } from '../../../domain/production/enterprise/errors/invalid-production-order-error.ts';
import { LotNotFoundError } from '../../../domain/production/application/errors/lot-not-found-error.ts';
import { InvalidQueueOrderError } from '../../../domain/production/application/errors/invalid-queue-order-error.ts';
import { InvalidPlannedDateError } from '../../../domain/production/application/errors/invalid-planned-date-error.ts';
import { OrderAlreadyOnMachineError } from '../../../domain/production/application/errors/order-already-on-machine-error.ts';
import { NotAllowedError } from '../../../domain/production/application/errors/not-allowed-error.ts';
import { ProductionOrderCompletedError } from '../../../domain/production/application/errors/production-order-completed-error.ts';
import { ProductionOrderNotFoundError } from '../../../domain/production/application/errors/production-order-not-found-error.ts';
import { InvalidMachineError } from '../../../domain/production/enterprise/errors/invalid-machine-error.ts';
import { InvalidProductionQuantityError } from '../../../domain/production/enterprise/errors/invalid-production-quantity-error.ts';

/** Converte o erro do Either em resposta HTTP. Erro desconhecido é relançado (500). */
export function toHttpException(error: Error): HttpException {
  if (error instanceof ImportValidationError) {
    return new UnprocessableEntityException({
      statusCode: 422,
      message: error.message,
      errors: error.errors,
    });
  }

  if (error instanceof InvalidCredentialsError) {
    return new UnauthorizedException(error.message);
  }

  if (error instanceof NotAllowedError) {
    return new ForbiddenException(error.message);
  }

  if (
    error instanceof MachineNotFoundError ||
    error instanceof LotNotFoundError ||
    error instanceof ProcessTimeNotFoundError ||
    error instanceof DayNoteNotFoundError ||
    error instanceof ProductNotFoundError ||
    error instanceof ImportedFileNotFoundError ||
    error instanceof ProductionOrderNotFoundError ||
    error instanceof UserNotFoundError
  ) {
    return new NotFoundException(error.message);
  }

  if (
    error instanceof EmailAlreadyInUseError ||
    error instanceof MachineNameAlreadyInUseError ||
    error instanceof OrderNumberAlreadyInUseError ||
    error instanceof ProductCodeAlreadyInUseError ||
    error instanceof ProductionOrderCompletedError
  ) {
    return new ConflictException(error.message);
  }

  if (
    error instanceof InvalidUserError ||
    error instanceof InvalidMachineError ||
    error instanceof InvalidPositionError ||
    error instanceof OrderAlreadyOnMachineError ||
    error instanceof InvalidPlannedDateError ||
    error instanceof InvalidQueueOrderError ||
    error instanceof InvalidProcessTimeError ||
    error instanceof InvalidDayNoteError ||
    error instanceof InvalidProductError ||
    error instanceof InvalidProductionOrderError ||
    error instanceof InvalidPeriodError ||
    error instanceof InvalidProductionQuantityError
  ) {
    return new BadRequestException(error.message);
  }

  throw error;
}
