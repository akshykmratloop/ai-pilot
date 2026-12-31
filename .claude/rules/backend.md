# Backend

Fastify + Zod type provider. Config validated at startup; missing provider credentials register the provider as unavailable (503 at the boundary), never a crash. Vendor SDKs only inside `providers/<capability>/<vendor>/`. RFC 7807 errors. SSE for streaming. Structured logs; never log keys or full prompts with PII.
