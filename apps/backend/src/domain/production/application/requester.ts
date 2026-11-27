import type { UserRole } from '../../auth/enterprise/user.ts';

/** Quem executa a operação, como vem da sessão autenticada. */
export interface Requester {
  user_id: string;
  role: UserRole;
  machine_id: string | null;
}

/** PCP acessa qualquer máquina; operador, só a sua (RF-007, RN-011). */
export function canAccessMachine(requester: Requester, machine_id: string) {
  return requester.role === 'PCP' || requester.machine_id === machine_id;
}
