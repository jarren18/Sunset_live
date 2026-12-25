declare namespace Cloudflare {
  interface Env {
    DB: D1Database
    IMAGES: R2Bucket
    HUB: DurableObjectNamespace
    ASSETS: Fetcher
    ALLOW_TEST_LIBRARIES: string
    TEST_MIGRATIONS: import('cloudflare:test').D1Migration[]
  }
}
