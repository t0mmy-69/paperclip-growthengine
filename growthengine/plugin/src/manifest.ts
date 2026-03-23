import type { PaperclipPluginManifestV1 } from "@paperclipai/plugin-sdk";

const manifest: PaperclipPluginManifestV1 = {
  id: "growthengine",
  apiVersion: 1,
  version: "0.1.0",
  displayName: "GrowthEngine",
  description:
    "AI marketing team for X growth — approval queue, target accounts, voice fingerprint",
  author: "GrowthEngine",
  categories: ["automation", "ui"],

  capabilities: [
    "companies.read",
    "issues.read",
    "issues.create",
    "issues.update",
    "agents.read",
    "agents.invoke",
    "plugin.state.read",
    "plugin.state.write",
    "events.subscribe",
    "ui.page.register",
    "ui.sidebar.register",
  ],

  entrypoints: {
    worker: "./dist/worker.js",
    ui: "./dist/ui",
  },

  ui: {
    slots: [
      {
        type: "page",
        id: "ge-dashboard",
        displayName: "GrowthEngine",
        exportName: "GrowthEngineDashboard",
        routePath: "growthengine",
      },
      {
        type: "sidebar",
        id: "ge-sidebar",
        displayName: "GrowthEngine",
        exportName: "GrowthEngineSidebar",
      },
    ],
  },
};

export default manifest;
