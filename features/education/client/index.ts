import { queryOptions, useQuery } from "@tanstack/react-query";
import { fetchSection } from "@/lib/graphql/client";
import { EducationsOperation } from "@/lib/graphql/generated/operations";
import { educationKeys } from "../keys";
import type { EducationEntry } from "../types";

export type { EducationEntry };

async function fetchEducation(): Promise<EducationEntry[]> {
  return fetchSection(EducationsOperation, "educations");
}

export const educationQuery = queryOptions({
  queryKey: educationKeys.all,
  queryFn: fetchEducation,
});

export function useEducation() {
  return useQuery(educationQuery);
}
