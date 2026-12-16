/**
 * What the browser knows about a GraphQL operation: its persisted hash
 * and name, never its text. The type parameters carry the result and
 * variables types (phantom: nothing holds them at runtime).
 * Instances are generated into lib/graphql/generated/operations.ts.
 */
export interface PersistedOperation<TResult, TVariables> {
  readonly id: string;
  readonly name: string;
  /** Type-only marker; always undefined. */
  readonly __types?: (variables: TVariables) => TResult;
}
