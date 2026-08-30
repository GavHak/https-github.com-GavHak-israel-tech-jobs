/**
 * Proxy-aware fetch.
 *
 * Node's global `fetch` ignores `HTTP_PROXY` / `HTTPS_PROXY`, so on any machine
 * behind a corporate or sandbox egress proxy every scrape and image download
 * fails — often with a misleading 403 from the proxy that looks like the store
 * blocking us. Installing undici's env-driven dispatcher makes `fetch` honour
 * the same variables curl already does, `no_proxy` included.
 */
import { EnvHttpProxyAgent, setGlobalDispatcher } from 'undici';

let installed = false;

export const installProxy = (): string | null => {
  if (installed) return proxyUrl();
  installed = true;

  const url = proxyUrl();
  if (!url) return null;

  setGlobalDispatcher(new EnvHttpProxyAgent());
  return url;
};

const proxyUrl = (): string | null =>
  process.env.HTTPS_PROXY ?? process.env.https_proxy ?? process.env.HTTP_PROXY ?? process.env.http_proxy ?? null;
