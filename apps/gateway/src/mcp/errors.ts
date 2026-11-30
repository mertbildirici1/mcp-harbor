import { McpError, ErrorCode } from '@modelcontextprotocol/sdk/types.js';

export type HarborOutcome =
  | 'success'
  | 'denied'
  | 'invalid'
  | 'timeout'
  | 'cancelled'
  | 'upstream_unavailable'
  | 'tool_error';

export function sanitizeErrorMessage(error: unknown, traceId: string): string {
  if (error instanceof McpError) {
    return `${error.message} (trace ${traceId})`;
  }
  if (error instanceof Error) {
    const message = error.message.replace(/\s+/g, ' ').slice(0, 240);
    return `${message} (trace ${traceId})`;
  }
  return `Unexpected error (trace ${traceId})`;
}

export function mapUpstreamError(error: unknown, traceId: string): {
  outcome: HarborOutcome;
  mcpError?: McpError;
  toolError?: { content: Array<{ type: 'text'; text: string }>; isError: true };
} {
  if (error instanceof McpError) {
    if (error.code === ErrorCode.RequestTimeout) {
      return {
        outcome: 'timeout',
        mcpError: new McpError(
          ErrorCode.RequestTimeout,
          `Upstream timed out; outcome may be unknown (trace ${traceId})`,
        ),
      };
    }
    if (error.message.toLowerCase().includes('cancel') || error.code === ErrorCode.ConnectionClosed) {
      return {
        outcome: 'cancelled',
        mcpError: new McpError(ErrorCode.ConnectionClosed, sanitizeErrorMessage(error, traceId)),
      };
    }
    return {
      outcome: 'upstream_unavailable',
      mcpError: new McpError(ErrorCode.InternalError, sanitizeErrorMessage(error, traceId)),
    };
  }

  if (error instanceof Error && error.name === 'AbortError') {
    return {
      outcome: 'cancelled',
      mcpError: new McpError(ErrorCode.ConnectionClosed, `Request cancelled (trace ${traceId})`),
    };
  }

  return {
    outcome: 'upstream_unavailable',
    mcpError: new McpError(ErrorCode.InternalError, sanitizeErrorMessage(error, traceId)),
  };
}

export function invalidParams(message: string, traceId: string): McpError {
  return new McpError(ErrorCode.InvalidParams, `${message} (trace ${traceId})`);
}

export function methodNotFound(method: string, traceId: string): McpError {
  return new McpError(ErrorCode.MethodNotFound, `Unsupported method ${method} (trace ${traceId})`);
}
