function getApiOrigin(value) {
  if (typeof value !== "string" || value.trim() === "") return null

  try {
    const url = new URL(value)
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    ) {
      return null
    }
    return url.origin
  } catch {
    return null
  }
}

export default {
  async fetch(request, env) {
    const incomingUrl = new URL(request.url)
    if (
      incomingUrl.pathname === "/api" ||
      incomingUrl.pathname.startsWith("/api/")
    ) {
      const apiOrigin = getApiOrigin(env.API_ORIGIN)
      if (!apiOrigin) {
        return Response.json(
          { error: "The API origin is not configured." },
          { status: 503 },
        )
      }

      const targetUrl = new URL(
        `${incomingUrl.pathname}${incomingUrl.search}`,
        apiOrigin,
      )
      const upstreamRequest = new Request(targetUrl, request)

      for (const name of [
        "x-forwarded-for",
        "x-forwarded-host",
        "x-forwarded-port",
        "x-forwarded-proto",
      ]) {
        upstreamRequest.headers.delete(name)
      }
      upstreamRequest.headers.set(
        "x-forwarded-proto",
        incomingUrl.protocol.slice(0, -1),
      )

      const clientIp = request.headers.get("cf-connecting-ip")
      if (clientIp) {
        upstreamRequest.headers.set("x-forwarded-for", clientIp)
      }

      return fetch(upstreamRequest)
    }

    return env.ASSETS.fetch(request)
  },
}
