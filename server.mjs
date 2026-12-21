import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import nodemailer from 'nodemailer';

const recipient = 'advokataleksandragrujic@gmail.com';
const emailPattern = /^[^\s@<>(),;:"\\[\]]+@[a-z0-9.-]+\.[a-z0-9-]+$/i;
const bodyLimit = 24 * 1024;
const allowedFiles = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/main.js', ['main.js', 'text/javascript; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
]);
const assetTypes = { png: 'image/png', webp: 'image/webp', ttf: 'font/ttf' };

function sendJson(response, status, payload) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify(payload));
}

export function createSiteServer({ transport, sender } = {}) {
  let rateWindowEnds = 0;
  let totalAttempts = 0;
  const attemptsByAddress = new Map();

  return createServer(async (request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    const path = request.url.split('?', 1)[0];

    if (path === '/api/kontakt') {
      if (request.method !== 'POST') {
        response.setHeader('Allow', 'POST');
        return sendJson(response, 405, { code: 'method' });
      }
      if (request.headers['sec-fetch-site'] === 'cross-site') {
        return sendJson(response, 403, { code: 'origin' });
      }
      const contentType = request.headers['content-type']?.split(';', 1)[0].trim();
      if (contentType !== 'application/json') {
        return sendJson(response, 415, { code: 'format' });
      }
      if (!transport || !sender) {
        return sendJson(response, 503, { code: 'unavailable' });
      }

      const chunks = [];
      let size = 0;
      let data;
      try {
        for await (const chunk of request.iterator({ destroyOnReturn: false })) {
          size += chunk.length;
          if (size > bodyLimit) {
            request.resume();
            return sendJson(response, 413, { code: 'invalid' });
          }
          chunks.push(chunk);
        }
        data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        return sendJson(response, 400, { code: 'invalid' });
      }

      const name = typeof data?.name === 'string' ? data.name.trim() : '';
      const email = typeof data?.email === 'string' ? data.email.trim() : '';
      const message = typeof data?.message === 'string' ? data.message.trim() : '';
      if (name.length > 120 || email.length > 254 || !emailPattern.test(email) || !message || message.length > 4000) {
        return sendJson(response, 400, { code: 'invalid' });
      }

      const now = Date.now();
      if (now >= rateWindowEnds) {
        rateWindowEnds = now + 60_000;
        totalAttempts = 0;
        attemptsByAddress.clear();
      }
      const address = request.socket.remoteAddress;
      const attempts = attemptsByAddress.get(address) || 0;
      if (attempts >= 8 || totalAttempts >= 24) {
        response.setHeader('Retry-After', Math.ceil((rateWindowEnds - now) / 1000));
        return sendJson(response, 429, { code: 'rate' });
      }
      totalAttempts += 1;
      attemptsByAddress.set(address, attempts + 1);

      try {
        const result = await transport.sendMail({
          from: sender,
          to: recipient,
          replyTo: email,
          subject: 'Upit sa sajta',
          text: [...(name ? ['Ime: ' + name] : []), 'Imejl: ' + email, '', message].join('\n'),
        });
        if (!result.accepted?.length) return sendJson(response, 502, { code: 'delivery' });
        return sendJson(response, 200, { ok: true });
      } catch {
        return sendJson(response, 502, { code: 'delivery' });
      }
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.setHeader('Allow', 'GET, HEAD');
      response.writeHead(405).end();
      return;
    }
    const asset = /^\/assets\/[a-z0-9-]+\.(png|webp|ttf)$/i.exec(path);
    const file = allowedFiles.get(path) || (asset && [path.slice(1), assetTypes[asset[1]]]);
    if (file) {
      try {
        const content = await readFile(new URL(file[0], import.meta.url));
        response.setHeader('Content-Security-Policy', "default-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
        response.writeHead(200, { 'Content-Type': file[1], 'Content-Length': content.length });
        return response.end(request.method === 'HEAD' ? undefined : content);
      } catch (error) {
        if (error.code !== 'ENOENT') return response.writeHead(500).end();
      }
    }
    response.writeHead(404).end();
  });
}

if (resolve(process.argv[1] || '.') === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || (process.env.PORT ? '0.0.0.0' : '127.0.0.1');
  const smtpPort = Number(process.env.SMTP_PORT || 587);
  const { SMTP_HOST: smtpHost, SMTP_USER: user, SMTP_PASSWORD: pass, SMTP_FROM: from } = process.env;
  const transport = smtpHost && user && pass && from ? nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpPort === 465,
    requireTLS: smtpPort !== 465,
    auth: { user, pass },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 15_000,
  }) : undefined;

  createSiteServer({ transport, sender: from }).listen(port, host, () => {
    console.log('Sajt sluša na ' + host + ':' + port + (transport ? '' : ' (slanje imejla nije podešeno)'));
  });
}
