interface Schema<T> {
  safeParse: (value: unknown) => {
    success: boolean;
    data?: T;
    error?: { issues: readonly { path: readonly PropertyKey[] }[] };
  };
}

/**
 * Reads a list the server sent, leaving out the entries this app cannot read.
 *
 * A phone keeps an old app for months. When the server learns a new kind of
 * property, one such home must not empty the whole page for that app. Null when
 * the answer itself is wrong, or nothing in it could be read: an empty page
 * would then claim there is nothing to show.
 */
export function readableList<T>(schema: Schema<T>, json: unknown): { data: T; received: number; dropped: number } | null {
  const sent = (json as { items?: unknown } | null)?.items;
  if (!Array.isArray(sent)) return null;
  const read = (items: readonly unknown[]) => schema.safeParse({ ...(json as object), items });

  const whole = read(sent);
  if (whole.success && whole.data !== undefined) return { data: whole.data, received: sent.length, dropped: 0 };

  const bad = new Set(
    whole.error?.issues.map(({ path }) => (path[0] === 'items' && typeof path[1] === 'number' ? path[1] : null)),
  );
  if (bad.has(null) || bad.size === sent.length) return null;
  const rest = read(sent.filter((_, index) => !bad.has(index)));
  return rest.success && rest.data !== undefined ? { data: rest.data, received: sent.length, dropped: bad.size } : null;
}
