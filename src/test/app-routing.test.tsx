import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

describe("Tellio route tree", () => {
  const expectedPaths = [
    "/",
    "/auth",
    "/onboarding",
    "/anonymity",
    "/privacy",
    "/terms",
    "/recover",
    "/ama",
    "/ama/honest-notes",
    "/t/sample-secret",
    "/app/inbox",
    "/app/links",
    "/app/settings",
    "/app/org/erasong-hub",
    "/app/admin",
  ];

  it.each(expectedPaths)("resolves %s to a concrete route", (pathname) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const matches = router.matchRoutes(pathname);
    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });
});
