import pino from 'pino';

/** How far down a cause chain to look. Ours are two or three deep. */
const MAX_CAUSES = 10;

/** Postgres fields that can quote a row or a bound value. */
const VALUE_FIELDS = ['params', 'detail', 'where'] as const;

/** Postgres's "data exception" class: its message ends with the value it refused. */
const DATA_EXCEPTION_CLASS = '22';

/** This error's own message, without any value that was bound to a query. */
function messageWithoutValues(error: Error): string {
  if ('params' in error && Array.isArray(error.params)) {
    // Drizzle writes "Failed query: <sql>\nparams: <values>", and a value may hold line breaks.
    return error.message.replace(/\nparams: [\s\S]*$/, '');
  }
  if ('code' in error && typeof error.code === 'string' && error.code.startsWith(DATA_EXCEPTION_CLASS)) {
    return error.message.replace(/"[\s\S]*"/, '"…"');
  }
  return error.message;
}

/**
 * How the logger writes an error: pino's own way, minus query values.
 *
 * Drizzle puts every bound value in the message, the stack and `params`, so a
 * failed query would leave phone numbers, names and messages in the hosting
 * logs, past the deletion of the account they belong to. The SQL, the error
 * code and the constraint are kept: they are what a failure is debugged with.
 */
export function serializeError(error: unknown): unknown {
  if (!(error instanceof Error)) return error;

  const serialized: Record<string, unknown> = { ...pino.stdSerializers.err(error) };
  for (const field of VALUE_FIELDS) delete serialized[field];

  // pino joins the causes' messages and stacks into the outer error's.
  let message = String(serialized.message);
  let stack = String(serialized.stack);
  let current: unknown = error;
  for (let depth = 0; depth < MAX_CAUSES && current instanceof Error; depth += 1) {
    const original = current.message;
    const safe = messageWithoutValues(current);
    if (safe !== original) {
      message = message.replaceAll(original, () => safe);
      stack = stack.replaceAll(original, () => safe);
    }
    current = current.cause;
  }

  return { ...serialized, message, stack };
}
