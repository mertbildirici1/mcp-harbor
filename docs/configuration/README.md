# Configuration

Precedence (highest first for deployment secrets/limits):

1. **Environment** — listen bind, ports, DB URL, master key path, allowlists, demo bootstrap
2. **Bootstrap file / env JSON** — `HARBOR_BOOTSTRAP_SERVERS`
3. **Operator dashboard / API** — servers, keys, policies (in-process for MVP security store)

See [`.env.example`](../../.env.example).

## Important variables

| Variable                          | Purpose                                                    |
| --------------------------------- | ---------------------------------------------------------- |
| `DATABASE_URL`                    | Postgres connection                                        |
| `HARBOR_LISTEN` / `HARBOR_PORT`   | Gateway bind (default loopback via Make)                   |
| `HARBOR_ALLOWED_ORIGINS`          | Browser CORS / UI origins                                  |
| `HARBOR_ALLOWED_UPSTREAM_ORIGINS` | SSRF allowlist for HTTP upstreams                          |
| `HARBOR_MASTER_KEY_PATH`          | AES key file for secret encryption                         |
| `HARBOR_DEMO_BOOTSTRAP`           | Create demo operator + allow-all key (dev only)            |
| `HARBOR_LOCAL_OPEN_UI`            | Passwordless dashboard for loopback (default on loopback)  |
| `HARBOR_GATEWAY_URL`              | Web→gateway rewrite target (Docker: `http://gateway:8080`) |

## MCP client example

```json
{
  "mcpServers": {
    "harbor": {
      "url": "http://127.0.0.1:8080/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_HARBOR_KEY"
      }
    }
  }
}
```

Clients that cannot send a Bearer header are unsupported until a secure alternative exists.
Do not disable authentication to make them work.
