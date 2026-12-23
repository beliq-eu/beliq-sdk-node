/**
 * Every request carries the API key, so the client sends none over plain HTTP to
 * another host and none to wherever a redirect points.
 */
import {
  createServer,
  type IncomingHttpHeaders,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Beliq } from '../src/client';

const API_KEY = 'blq_test_key';

const servers: Server[] = [];

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map((server) => new Promise<void>((resolve) => server.close(() => resolve()))),
  );
});

async function listen(
  handler: (req: IncomingMessage, res: ServerResponse) => void,
): Promise<{ origin: string; seen: IncomingHttpHeaders[] }> {
  const seen: IncomingHttpHeaders[] = [];
  const server = createServer((req, res) => {
    seen.push(req.headers);
    handler(req, res);
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as AddressInfo;
  return { origin: `http://127.0.0.1:${port}`, seen };
}

describe('a redirect', () => {
  it.each([301, 302, 307, 308])('answered %i is refused, and its target never sees the key', async (status) => {
    const target = await listen((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ success: true, data: {} }));
    });
    const api = await listen((_req, res) => {
      res.writeHead(status, { location: `${target.origin}/v1/me` });
      res.end();
    });

    const beliq = new Beliq({ apiKey: API_KEY, baseUrl: api.origin, maxRetries: 0 });

    await expect(beliq.me()).rejects.toThrow();
    expect(api.seen).toHaveLength(1);
    expect(api.seen[0]['x-api-key']).toBe(API_KEY);
    expect(target.seen).toHaveLength(0);
  });
});

describe('baseUrl', () => {
  it.each([
    'https://api.beliq.eu',
    'https://staging.beliq.eu/',
    'http://localhost:3000',
    'http://LOCALHOST:3000',
    'http://127.0.0.1:8080',
    'http://[::1]:8080',
  ])('takes %s', (baseUrl) => {
    expect(() => new Beliq({ apiKey: API_KEY, baseUrl, fetch: vi.fn() })).not.toThrow();
  });

  it.each([
    'http://api.beliq.eu',
    'http://staging.beliq.eu/',
    'http://localhost.example.com',
    'http://127.0.0.1.nip.io',
    'http://192.168.1.10:8080',
    'ftp://api.beliq.eu',
    'ws://localhost:3000',
    'api.beliq.eu',
    '',
  ])('refuses %j before any request', (baseUrl) => {
    const fetchImpl = vi.fn();
    expect(() => new Beliq({ apiKey: API_KEY, baseUrl, fetch: fetchImpl })).toThrow(
      /baseUrl must be an https URL, or an http URL on localhost/,
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('does not repeat a refused baseUrl in the error, which may hold credentials', () => {
    const baseUrl = 'http://user:s3cret@api.beliq.eu';
    expect(() => new Beliq({ apiKey: API_KEY, baseUrl, fetch: vi.fn() })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('s3cret') }),
    );
  });
});
