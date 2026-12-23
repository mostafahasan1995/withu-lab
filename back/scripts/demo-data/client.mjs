// Throttled JSON client for the WithU API, used by the demo data script.
// Tokens never leave this module: they are not printed and not written to the manifest.

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class ApiError extends Error {
  constructor(method, path, status, body) {
    super(`${method} ${path} -> ${status} ${summarize(body)}`);
    this.status = status;
    this.body = body;
  }
}

function summarize(body) {
  if (body && typeof body === 'object') {
    const text = JSON.stringify(body.errors ?? body.message ?? body);
    return text.length > 400 ? `${text.slice(0, 400)}...` : text;
  }
  return String(body ?? '').slice(0, 200);
}

/** One client per base URL; every request waits so the script stays under `perMinute`. */
export function createClient({
  baseUrl,
  perMinute = 50,
  lang = 'ar',
  log = () => {},
}) {
  const root = baseUrl.replace(/\/+$/, '');
  const gap = Math.ceil(60_000 / perMinute);
  let last = 0;
  let count = 0;

  async function request(method, path, { body, query, token, form } = {}) {
    const wait = last + gap - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
    count += 1;
    const url = new URL(`${root}/api/v1/${path.replace(/^\/+/, '')}`);
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value !== undefined && value !== null && value !== '')
        url.searchParams.set(key, String(value));
    }
    const headers = { accept: 'application/json', lang };
    if (token) headers.authorization = `Bearer ${token}`;
    let payload;
    if (form) {
      payload = form;
    } else if (body !== undefined) {
      headers['content-type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    for (let attempt = 0; ; attempt += 1) {
      const response = await fetch(
        url,
        payload === undefined
          ? { method, headers }
          : { method, headers, body: payload },
      );
      const text = await response.text();
      let data;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = text;
      }
      if (response.status === 429 && attempt < 3) {
        const retry = Number(response.headers.get('retry-after')) || 30;
        log(`rate limited, waiting ${retry}s`);
        await sleep(retry * 1000);
        continue;
      }
      if (!response.ok) throw new ApiError(method, path, response.status, data);
      return data;
    }
  }

  return {
    request,
    get: (path, query, token) => request('GET', path, { query, token }),
    post: (path, body, token) => request('POST', path, { body, token }),
    put: (path, body, token) => request('PUT', path, { body, token }),
    get requests() {
      return count;
    },
  };
}

/** `data` of a `{success, message, data}` answer. */
export const dataOf = (answer) =>
  answer && typeof answer === 'object' && 'data' in answer
    ? answer.data
    : answer;

/** Rows of a list answer: a plain array, a Laravel page (`data.data`) or `{items}`. */
export function rowsOf(answer) {
  const data = dataOf(answer);
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object') {
    for (const key of ['data', 'items', 'rows', 'list', 'results']) {
      if (Array.isArray(data[key])) return data[key];
    }
  }
  return [];
}

/** Saudi mobile in the form the business login wants (05xxxxxxxx). */
export function localPhone(phone) {
  const digits = String(phone).replace(/\D/g, '');
  if (digits.startsWith('966')) return `0${digits.slice(3)}`;
  if (digits.startsWith('5')) return `0${digits}`;
  return digits;
}

/** Same phone in the international form the tenant login wants (9665xxxxxxxx). */
export function intlPhone(phone) {
  const digits = localPhone(phone);
  return digits.startsWith('0') ? `966${digits.slice(1)}` : digits;
}

export async function loginBusiness(client, phone, code) {
  await client.post('business/login', {
    phone: localPhone(phone),
    type_message: 'sms',
  });
  const answer = dataOf(
    await client.post('business/checkCode', { phone: localPhone(phone), code }),
  );
  if (!answer?.access_token) throw new Error('business login gave no token');
  return { token: answer.access_token, id: answer.id };
}

export async function loginOrdinary(client, phone, code) {
  await client.post('ordinaries/login', {
    phone: intlPhone(phone),
    type_message: 'sms',
  });
  const answer = dataOf(
    await client.post('ordinaries/checkCode', {
      phone: intlPhone(phone),
      code,
    }),
  );
  if (!answer?.access_token) throw new Error('tenant login gave no token');
  return { token: answer.access_token, id: answer.id, user: answer };
}

export async function loginAdmin(client, email, password) {
  const answer = dataOf(await client.post('admin/login', { email, password }));
  if (!answer?.access_token) throw new Error('admin login gave no token');
  return { token: answer.access_token, id: answer.id };
}
