import { parseCommandEnvelope, CommandEnvelopeError } from '../../packages/nodaltra-sync-protocol/src/command-envelope.mjs';
import { acceptCommand, CommandLedgerError } from '../../packages/nodaltra-postgres-command-ledger/src/command-ledger.mjs';

export { CommandEnvelopeError, CommandLedgerError };

export async function executeCommandIngress({ pool, context, body, handlers, authorizeCommand = null }) {
  const envelope = parseCommandEnvelope(body);
  const handler = handlers?.[envelope.commandType];
  if (typeof handler !== 'function') {
    const error = new Error('El tipo de comando todavía no tiene un handler de dominio registrado.');
    error.name = 'CommandHandlerUnavailableError';
    error.code = 'COMMAND_HANDLER_UNAVAILABLE';
    error.status = 422;
    throw error;
  }
  return acceptCommand(pool, { context, envelope, applyDomainCommand: handler, authorizeCommand });
}
