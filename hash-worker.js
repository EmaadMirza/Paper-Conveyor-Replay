self.onmessage = async ({ data: { id, text } }) => {
  try {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    const digest = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
    self.postMessage({ id, digest });
  } catch {
    self.postMessage({ id, error: true });
  }
};
