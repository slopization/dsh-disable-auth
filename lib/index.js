/**
 * dsh-disable-auth — Host half.
 *
 * Disables DSH's stock browser authentication so an external reverse proxy
 * (nginx) is the sole authentication edge.
 *
 * The stock gate lives on the HostConnectionService:
 *   - admit(request)             -> { peer } | { rejection: 401 | 403 }
 *       dsh 0.2.2 calls this DIRECTLY from the /api HTTP handler, so it is the
 *       gate that actually decides every API request. Overriding
 *       requestRejection() alone (as earlier versions did) no longer works
 *       because that wrapper is not on the request path any more.
 *   - requestRejection(request)  -> 401 | 403 | undefined (older callers)
 *   - authorizeIndex(req, res)   -> boolean (index-page token/cookie gate)
 *
 * After this plugin is active, any request that reaches the loopback DSH
 * listener is admitted as the owner browser peer. Security therefore rests
 * entirely on the external reverse proxy being the only network path to DSH.
 *
 * @module dsh-disable-auth
 */

/** Cordis plugin name. */
export const name = 'disable-auth'

/** Services this plugin reads; injection guarantees connection exists first. */
export const inject = ['connection']

/**
 * Disable the stock browser auth by overriding the connection service gates.
 * @param ctx - Host context carrying the connection service.
 */
export function apply(ctx) {
  const connection = ctx.connection
  if (connection === void 0 || connection === null) {
    throw new Error('dsh-disable-auth: `connection` service is not available')
  }

  const hasAdmit = typeof connection.admit === 'function'
  const hasRequestRejection = typeof connection.requestRejection === 'function'
  if (!hasAdmit && !hasRequestRejection) {
    throw new Error('dsh-disable-auth: connection exposes neither admit() nor requestRejection() (upstream shape changed?)')
  }

  // dsh >= 0.2.2: the /api handler calls admit() directly. Admit everything as
  // the owner browser peer, which is what an authenticated browser would get.
  if (hasAdmit) {
    connection.admit = () => {
      const peer = connection.browserPeer
      return peer === void 0 ? { rejection: 403 } : { peer }
    }
  }

  // Older callers (and the wrapper itself) keep working.
  if (hasRequestRejection) connection.requestRejection = () => undefined

  // Always allow the index page (no token-URL exchange, no cookie check).
  connection.authorizeIndex = () => true
}
