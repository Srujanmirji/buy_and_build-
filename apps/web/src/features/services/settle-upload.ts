/** How long a cancelled upload is given to show up before the server is asked again. */
const SETTLE_MS = 2000;

/**
 * Cancelling only stops the browser waiting: the file may be stored already.
 * So the server is asked, twice if need be, as DocumentUpload does.
 */
export async function settleUpload(
  isStored: () => Promise<boolean>,
): Promise<'sent' | 'cancelled' | 'unknown'> {
  try {
    if (await isStored()) return 'sent';
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    return (await isStored()) ? 'sent' : 'cancelled';
  } catch {
    return 'unknown';
  }
}
