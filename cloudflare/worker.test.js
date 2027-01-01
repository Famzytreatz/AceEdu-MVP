import assert from "node:assert/strict"
import test from "node:test"
import worker from "./worker.js"

test("proxies API requests to the configured origin with trusted proxy headers", async () => {
  const originalFetch = globalThis.fetch
  let forwardedRequest
  globalThis.fetch = async (request) => {
    forwardedRequest = request
    return Response.json({ status: "ok" })
  }

  try {
    const request = new Request(
      "https://aceedu-mvp.theacesmadeit.workers.dev/api/health?ready=1",
      {
        method: "POST",
        body: JSON.stringify({ sample: true }),
        headers: {
          Origin: "https://aceedu-mvp.theacesmadeit.workers.dev",
          "Content-Type": "application/json",
          "CF-Connecting-IP": "203.0.113.8",
          "X-Forwarded-For": "spoofed",
          "X-Forwarded-Proto": "http",
        },
      },
    )
    const response = await worker.fetch(request, {
      API_ORIGIN: "https://aceedu-api.onrender.com",
      ASSETS: { fetch: () => assert.fail("API requests must not reach assets") },
    })

    assert.deepEqual(await response.json(), { status: "ok" })
    assert.equal(
      forwardedRequest.url,
      "https://aceedu-api.onrender.com/api/health?ready=1",
    )
    assert.equal(
      forwardedRequest.headers.get("origin"),
      "https://aceedu-mvp.theacesmadeit.workers.dev",
    )
    assert.equal(forwardedRequest.headers.get("x-forwarded-for"), "203.0.113.8")
    assert.equal(forwardedRequest.headers.get("x-forwarded-proto"), "https")
    assert.equal(await forwardedRequest.text(), '{"sample":true}')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test("returns a clear error for an invalid API origin", async () => {
  const response = await worker.fetch(
    new Request("https://aceedu-mvp.theacesmadeit.workers.dev/api/health"),
    {
      API_ORIGIN: "http://localhost:3001",
      ASSETS: { fetch: () => assert.fail("API requests must not reach assets") },
    },
  )

  assert.equal(response.status, 503)
  assert.deepEqual(await response.json(), {
    error: "The API origin is not configured.",
  })
})

test("passes non-API requests to Cloudflare static assets", async () => {
  const request = new Request(
    "https://aceedu-mvp.theacesmadeit.workers.dev/dashboard",
  )
  let assetRequest
  const response = await worker.fetch(request, {
    ASSETS: {
      fetch: async (receivedRequest) => {
        assetRequest = receivedRequest
        return new Response("frontend")
      },
    },
  })

  assert.equal(await response.text(), "frontend")
  assert.equal(assetRequest, request)
})
