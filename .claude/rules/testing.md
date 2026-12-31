# Testing

Vitest. Core tests use the fake LLM provider (no network). One shared contract-test suite runs against every provider implementation. Every route: success, each validation boundary, 400/429/503. Sandbox tests prove generated HTML cannot fetch, read parent, or touch cookies. A feature is not done until green.
