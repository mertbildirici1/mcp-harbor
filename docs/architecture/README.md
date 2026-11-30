# Architecture

Harbor sits between AI clients and upstream MCP servers:

```text
MCP client  --Bearer-->  Harbor gateway (/mcp)
                              |  policy + routing + telemetry
                              +--> fixture / upstream MCP servers
Operator browser --cookie--> Web UI (/) --> same-origin /api/* --> gateway
```

- **Gateway** (`apps/gateway`): Streamable HTTP MCP endpoint, registry, policy, secrets, telemetry queue
- **Web** (`apps/web`): Landing + operator dashboard (Milestone 5)
- **Fixtures** (`fixtures/*`): Deterministic local MCP servers for demos/tests
- **DB** (`packages/db`): Migrations + readiness; MVP keeps some security/telemetry state in-process

Protocol: MCP SDK `1.22` Streamable HTTP (and stdio upstreams where allowlisted).

Diagram asset: [`harbor-identity.svg`](./harbor-identity.svg).
