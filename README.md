# dsh-disable-auth

A [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH) plugin that disables DSH's stock browser authentication so an external reverse proxy (nginx) is the sole authentication edge.

## Why

DSH's web server listens on loopback and gates every request with two stock checks on the `connection` service:

- **Trust fence** — rejects requests whose `Host`/`Origin` is not a trusted authority (HTTP 403).
- **Signed cookie** — requires the `dsh-auth-*` session cookie minted by DSH (HTTP 401).

When DSH sits behind a reverse proxy that forwards the public `Host` header, the trust fence rejects the proxied traffic, and the cookie flow adds a second authentication layer in front of the proxy's own. If the proxy (e.g. nginx `auth_basic`) is the only network path to DSH, both stock checks are redundant.

This plugin disables both at runtime, without patching DSH's code:

- `connection.admit()` — the gate the `/api` HTTP handler and the WebSocket upgrade path call — is overridden to admit every request as the owner browser peer.
- `connection.requestRejection()` — the older wrapper — is overridden to a no-op for compatibility with older callers.
- `connection.authorizeIndex()` — the index-page token/cookie gate — is overridden to always allow.

## Security model

**After installing this plugin, any request that reaches the DSH listener is admitted as the owner.** Security rests entirely on:

1. DSH listening on loopback only (the default for `dsh web`), and
2. your reverse proxy being the only network path to it, with its own authentication (e.g. nginx HTTP Basic auth) and cross-origin blocking.

Do not expose the DSH port directly. Do not run this plugin on a DSH instance reachable without a proxy.

## Compatibility

- DSH `>=0.2.0-rc.2` (works with both the `requestRejection`-based and the `admit`-based request paths)
- Node `>=22`

The plugin fails loudly at load time if the `connection` service no longer exposes `admit()` or `requestRejection()`.

## Install

From the DSH **Plugins** page (local directory), or through a plugin index entry:

```json
{
  "source": {
    "type": "git",
    "url": "https://github.com/slopization/dsh-disable-auth",
    "commit": "<sha>"
  }
}
```

## How it works

The plugin injects the `connection` Cordis service and overrides instance methods at runtime:

```js
export const inject = ['connection']

export function apply(ctx) {
  const connection = ctx.connection
  // ...guards...
  connection.admit = () => ({ peer: connection.browserPeer })
  connection.requestRejection = () => undefined
  connection.authorizeIndex = () => true
}
```

Because it is a runtime override (not a code patch), it survives DSH upgrades as long as the `connection` service keeps exposing these methods.

## License

MIT
