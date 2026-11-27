import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import z from 'zod';
import { AuthenticateUserUseCase } from '../../../domain/auth/application/usecases/authenticate-user-usecase.ts';
import { Public } from '../../auth/public.ts';
import { toHttpException } from '../errors/to-http-exception.ts';
import { ZodValidationPipe } from '../pipes/zod-validation-pipe.ts';

const authenticateBodySchema = z.object({
  email: z.string().trim().min(1),
  password: z.string().min(1),
});

type AuthenticateBody = z.infer<typeof authenticateBodySchema>;

@Public()
@Controller('sessions')
export class SessionsController {
  constructor(private readonly authenticateUser: AuthenticateUserUseCase) {}

  @Post()
  @HttpCode(200)
  async handle(
    @Body(new ZodValidationPipe(authenticateBodySchema)) body: AuthenticateBody,
  ) {
    const result = await this.authenticateUser.execute(body);

    if (result.isLeft()) {
      throw toHttpException(result.value);
    }

    return { access_token: result.value.access_token };
  }
}
