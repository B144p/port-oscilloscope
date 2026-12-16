import { queryOptions, useQuery } from "@tanstack/react-query";
import { fetchSection } from "@/lib/graphql/client";
import { ExperiencesOperation } from "@/lib/graphql/generated/operations";
import { experienceKeys } from "../keys";
import type { ExperienceEntry } from "../types";

export type { ExperienceEntry };

async function fetchExperience(): Promise<ExperienceEntry[]> {
  return fetchSection(ExperiencesOperation, "experiences");
}

export const experienceQuery = queryOptions({
  queryKey: experienceKeys.all,
  queryFn: fetchExperience,
});

export function useExperience() {
  return useQuery(experienceQuery);
}
