import { InvalidUserError } from '../../enterprise/errors/invalid-user-error.ts';

export const PASSWORD_MIN_LENGTH = 8;

/** Política mínima da senha original (o hash armazenado não passa por aqui). */
export function validatePassword(password: string): InvalidUserError | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return new InvalidUserError(
      'password',
      `A senha deve ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`,
    );
  }

  return null;
}
