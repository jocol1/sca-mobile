import { authenticateSca } from "./auth.ts";
import { createScaApp, rewriteScaRequest } from "./app.ts";

const app = createScaApp(authenticateSca);

Deno.serve((req) => app.fetch(rewriteScaRequest(req)));
