import { reportServerError } from './lib/server/logger';

export async function register(): Promise<void> {
  // Instrumentation hook ready for Next.js 15 server runtime
}

export async function onRequestError(
  err: unknown,
  request: { path: string; method: string; headers: Record<string, string | string[] | undefined> },
  context: { routerKind: string; routePath: string; routeType: string }
): Promise<void> {
  const rawReqId = request.headers['x-request-id'];
  const requestId = Array.isArray(rawReqId) ? rawReqId[0] : rawReqId;

  reportServerError(err, {
    requestId,
    path: request.path,
    method: request.method,
    routerKind: context.routerKind,
    routePath: context.routePath,
    routeType: context.routeType,
  });
}
