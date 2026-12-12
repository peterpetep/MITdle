// Types for importing the Worker in tests (server/test/proxy.test.ts).
export interface ProxyEnv {
  ORIGIN: string;
  CANONICAL_HOST: string;
  PROXY_SECRET: string;
}
declare const worker: { fetch(request: Request, env: ProxyEnv): Promise<Response> };
export default worker;
