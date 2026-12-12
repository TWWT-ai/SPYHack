// Keep the teammate shell's presentation, using the same raw evidence as the engine.
import { adaptCommandData } from '../../command-adapter.js';
import { getSelection } from './store.ts';

export function toBriefing() {
  const selection = getSelection();
  if (!selection) throw new Error('No engine plan has been selected.');
  const data = adaptCommandData(selection);
  return {
    ...data,
    dependencies: data.dependencies.map(d => ({ gateway: d.gatewayId, service: d.serviceId })),
  };
}
