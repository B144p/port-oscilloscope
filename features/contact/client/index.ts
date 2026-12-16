import { queryOptions, useQuery } from "@tanstack/react-query";
import { fetchSection } from "@/lib/graphql/client";
import { ContactsOperation } from "@/lib/graphql/generated/operations";
import { contactKeys } from "../keys";
import type { Contact } from "../types";

export type { Contact };

async function fetchContacts(): Promise<Contact[]> {
  return fetchSection(ContactsOperation, "contacts");
}

export const contactsQuery = queryOptions({
  queryKey: contactKeys.all,
  queryFn: fetchContacts,
});

export function useContacts() {
  return useQuery(contactsQuery);
}
