import type { components } from "@/shared/api/schema";

export type ProjectDetail = components["schemas"]["ProjectDetailResponse"];
export type TabProps = { projectId: string; project: ProjectDetail };
