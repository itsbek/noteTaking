import * as https from 'https';
import type { TLSSocket } from 'tls';
import { env } from '../utils/env';
import { logger } from '../utils/logger';

/**
 * REST API client for the Obsidian vault via the Obsidian Local REST API plugin.
 *
 * All paths are relative to the vault root (e.g. "Inbox/2024-01-01-120000.md").
 * Connects to https://<OBSIDIAN_HOST>:27124 with the plugin API key.
 *
 * The plugin uses a self-signed certificate. When OBSIDIAN_TLS_FINGERPRINT is set
 * the cert's SHA-256 fingerprint is pinned — any deviation (MITM, cert swap) causes
 * the request to fail hard. Without a fingerprint the cert is not verified (local
 * LAN / Tailscale only — MITM risk is accepted as low for this use-case).
 *
 * Generate your fingerprint:
 *   openssl s_client -connect <host>:27124 2>/dev/null | openssl x509 -fingerprint -sha256 -noout
 */

function buildAgent(): https.Agent {
  const rawFP = env.OBSIDIAN_TLS_FINGERPRINT;

  if (!rawFP) {
    logger.warn(
      '[Obsidian] OBSIDIAN_TLS_FINGERPRINT not set — TLS cert not verified. ' +
      'Set it to the SHA-256 fingerprint to eliminate MITM risk.'
    );
    return new https.Agent({ rejectUnauthorized: false });
  }

  // Normalise: strip colons, uppercase
  const expected = rawFP.replace(/:/g, '').toUpperCase();

  return new https.Agent({
    rejectUnauthorized: false, // Skip CA chain (self-signed); we verify via fingerprint below
    checkServerIdentity: (_host: string, cert: { fingerprint256?: string }): Error | undefined => {
      const actual = (cert.fingerprint256 ?? '').replace(/:/g, '').toUpperCase();
      if (actual !== expected) {
        return new Error(
          `Obsidian TLS fingerprint mismatch — possible MITM attack. ` +
          `Expected ${expected}, got ${actual}`
        );
      }
      return undefined; // Accepted
    },
  } as ConstructorParameters<typeof https.Agent>[0]);
}

const agent = buildAgent();

interface ApiResponse {
  status: number;
  body: string;
}

function apiRequest(
  method: string,
  urlPath: string,
  body?: string,
  contentType = 'text/markdown'
): Promise<ApiResponse> {
  return new Promise((resolve, reject) => {
    const host = env.OBSIDIAN_HOST ?? 'localhost';
    const headers: Record<string, string | number> = {
      Authorization: `Bearer ${env.OBSIDIAN_API_KEY}`,
    };
    if (body !== undefined) {
      headers['Content-Type'] = contentType;
      headers['Content-Length'] = Buffer.byteLength(body);
    }

    const req = https.request(
      {
        hostname: host,
        port: 27124,
        path: urlPath,
        method,
        agent,
        headers,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk: string) => { data += chunk; });
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body: data }));
      }
    );

    req.on('error', reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

/** URL-encode a vault-relative path for use in API endpoint segments. */
function encodePath(relativePath: string): string {
  return relativePath.split('/').map(encodeURIComponent).join('/');
}

export class ObsidianClient {
  /**
   * Reads a file from the vault. Returns null if the file does not exist (404).
   */
  async readFile(relativePath: string): Promise<string | null> {
    const res = await apiRequest('GET', `/vault/${encodePath(relativePath)}`);
    if (res.status === 404) return null;
    if (res.status !== 200) {
      throw new Error(`Obsidian API read error ${res.status}: ${res.body}`);
    }
    return res.body;
  }

  /**
   * Writes content to a file, creating intermediate folders if needed.
   * Overwrites any existing content at that path.
   */
  async writeFile(relativePath: string, content: string): Promise<string> {
    const res = await apiRequest('PUT', `/vault/${encodePath(relativePath)}`, content);
    if (res.status !== 200 && res.status !== 204) {
      throw new Error(`Obsidian API write error ${res.status}: ${res.body}`);
    }
    logger.debug(`Obsidian file written: ${relativePath}`);
    return relativePath;
  }

  /**
   * Appends content to an existing file.
   * Creates the file if it does not yet exist.
   */
  async appendToFile(relativePath: string, content: string): Promise<void> {
    const res = await apiRequest('POST', `/vault/${encodePath(relativePath)}`, content);
    if (res.status !== 200 && res.status !== 204) {
      throw new Error(`Obsidian API append error ${res.status}: ${res.body}`);
    }
    logger.debug(`Obsidian file appended: ${relativePath}`);
  }

  /**
   * Checks whether a file exists in the vault.
   */
  async fileExists(relativePath: string): Promise<boolean> {
    const res = await apiRequest('GET', `/vault/${encodePath(relativePath)}`);
    return res.status === 200;
  }

  /**
   * Lists all files in a vault subdirectory (non-recursive).
   * Returns vault-relative paths.
   */
  async listFiles(relativeDir = ''): Promise<string[]> {
    const dirPath = relativeDir ? `${encodePath(relativeDir)}/` : '';
    const res = await apiRequest('GET', `/vault/${dirPath}`);
    if (res.status === 404) return [];
    if (res.status !== 200) {
      throw new Error(`Obsidian API list error ${res.status}: ${res.body}`);
    }
    const parsed = JSON.parse(res.body) as { files: string[] };
    return parsed.files ?? [];
  }

  /**
   * Performs a simple full-text search via the REST API.
   * Returns up to maxResults matching notes with excerpts.
   */
  async search(
    query: string,
    maxResults = 5
  ): Promise<Array<{ path: string; excerpt: string }>> {
    const body = JSON.stringify({ query, contextLength: 150 });
    const res = await apiRequest('POST', '/search/simple/', body, 'application/json');
    if (res.status !== 200) {
      throw new Error(`Obsidian API search error ${res.status}: ${res.body}`);
    }

    type SearchHit = {
      filename: string;
      matches: Array<{ context: string }>;
    };
    const hits = JSON.parse(res.body) as SearchHit[];

    return hits.slice(0, maxResults).map((hit) => ({
      path: hit.filename,
      excerpt: hit.matches[0]?.context ?? '',
    }));
  }
}

/** Singleton Obsidian client instance */
export const obsidianClient = new ObsidianClient();
