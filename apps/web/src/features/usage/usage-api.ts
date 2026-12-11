import { usageQuotaSchema, type UsageQuota } from "@cwyd/shared";
import { apiRequest } from "../../lib/api/api-request";
import { throwIfResponseFailed } from "../../lib/api/throw-if-response-failed";

export async function getUsageQuota(): Promise<UsageQuota> {
  const response = await apiRequest("/usage");
  await throwIfResponseFailed(response);
  return usageQuotaSchema.parse(await response.json());
}
