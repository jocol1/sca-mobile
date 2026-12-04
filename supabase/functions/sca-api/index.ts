import { authenticateSca } from "./auth.ts";
import { createScaApp, rewriteScaRequest } from "./app.ts";
import { registerAdvisorRoutes } from "./routes/advisor.ts";
import { registerAssistantRoutes } from "./routes/assistant.ts";
import { registerDossierRoutes } from "./routes/dossiers.ts";
import { registerExtractRoutes } from "./routes/extract.ts";
import { registerI18nRoutes } from "./routes/i18n.ts";
import { registerLibraryRoutes } from "./routes/library.ts";
import { registerLookupRoutes } from "./routes/lookup.ts";
import { registerMeetingBriefRoutes } from "./routes/meeting-brief.ts";
import { registerMeetingHistoryRoutes } from "./routes/meeting-history.ts";
import { registerMentionSplitRoutes } from "./routes/mention-split.ts";
import { registerNetworkCleanupRoutes } from "./routes/network-cleanup.ts";
import { registerOpportunityRoutes } from "./routes/opportunity.ts";
import { registerPhotoRoutes } from "./routes/photo.ts";
import { registerRelationTrendRoutes } from "./routes/relation-trend.ts";
import { registerSaiRoutes } from "./routes/sai.ts";
import { registerSearchRoutes } from "./routes/search.ts";

const app = createScaApp(authenticateSca, (api) => {
  registerDossierRoutes(api);
  registerLookupRoutes(api);
  registerExtractRoutes(api);
  registerAssistantRoutes(api);
  registerSearchRoutes(api);
  registerOpportunityRoutes(api);
  registerLibraryRoutes(api);
  registerNetworkCleanupRoutes(api);
  registerMentionSplitRoutes(api);
  registerRelationTrendRoutes(api);
  registerMeetingBriefRoutes(api);
  registerMeetingHistoryRoutes(api);
  registerAdvisorRoutes(api);
  registerI18nRoutes(api);
  registerPhotoRoutes(api);
  registerSaiRoutes(api);
});

Deno.serve((req) => app.fetch(rewriteScaRequest(req)));
