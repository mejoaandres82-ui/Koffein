/** Cloudflare Worker entry point for Koffein Store. */
import handler from "vinext/server/fetch-handler";

export default {
  fetch(request: Request, env: any, ctx: any): Promise<Response> {
    return handler.fetch(request, env, ctx);
  },
};