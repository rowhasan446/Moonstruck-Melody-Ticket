// Small fetch wrapper: returns the JSON, or throws an Error with a readable message.
export async function api(url, method = 'GET', body) {
  let res;
  try {
    res = await fetch(url, { method, cache: 'no-store', headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body && JSON.stringify(body) });
  } catch { throw new Error('No connection to the server.'); }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !url.endsWith('/session')) { window.location.reload(); }
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong.'), { errors: data.errors });
  return data;
}
export const when = (iso) => iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Dhaka' }) : '';
