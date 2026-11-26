export async function checkRenewalDiagnosticPreview(
  request: (signal: AbortSignal) => Promise<boolean>,
  timeoutMs = 1000
): Promise<boolean> {
  const controller = new AbortController();
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<boolean>((resolve) => {
    timeoutId = setTimeout(() => {
      resolve(false);
      controller.abort();
    }, timeoutMs);
  });

  try {
    return await Promise.race([request(controller.signal), timeout]);
  } catch {
    return false;
  } finally {
    clearTimeout(timeoutId);
  }
}
