import type { Machine } from '../../../domain/production/enterprise/machine.ts';

export class MachinePresenter {
  static toHTTP(machine: Machine) {
    return {
      id: machine.id.toString(),
      name: machine.name,
    };
  }
}
