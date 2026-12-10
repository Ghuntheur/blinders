import type { PrFile, PrRef, ViewedState } from "./types";

const ENDPOINT = "https://api.github.com/graphql";
/** Mutations sent per request, as aliases. */
const MARK_BATCH = 25;

type Fetch = typeof fetch;

export class GithubError extends Error {}

async function gql<T>(
  token: string,
  query: string,
  variables: Record<string, unknown>,
  fetchFn: Fetch,
): Promise<T> {
  const res = await fetchFn(ENDPOINT, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  const body = (await res.json().catch(() => null)) as {
    data?: T;
    errors?: { message: string }[];
    message?: string;
  } | null;
  if (!res.ok) throw new GithubError(`HTTP ${res.status}${body?.message ? ` : ${body.message}` : ""}`);
  if (body?.errors?.length) throw new GithubError(body.errors.map((e) => e.message).join(" · "));
  if (!body?.data) throw new GithubError("réponse vide");
  return body.data;
}

const FILES_QUERY = `
query($owner: String!, $repo: String!, $number: Int!, $after: String) {
  repository(owner: $owner, name: $repo) {
    pullRequest(number: $number) {
      id
      files(first: 100, after: $after) {
        nodes { path viewerViewedState }
        pageInfo { hasNextPage endCursor }
      }
    }
  }
}`;

interface FilesData {
  repository: {
    pullRequest: {
      id: string;
      files: {
        nodes: { path: string; viewerViewedState: ViewedState }[];
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
      };
    } | null;
  } | null;
}

export async function fetchPullRequest(
  token: string,
  pr: PrRef,
  fetchFn: Fetch = fetch,
): Promise<{ id: string; files: PrFile[] }> {
  const files: PrFile[] = [];
  let id = "";
  let after: string | null = null;
  do {
    const data: FilesData = await gql<FilesData>(token, FILES_QUERY, { ...pr, after }, fetchFn);
    const pull = data.repository?.pullRequest;
    if (!pull) throw new GithubError(`PR introuvable : ${pr.owner}/${pr.repo}#${pr.number}`);
    id = pull.id;
    for (const n of pull.files.nodes) files.push({ path: n.path, state: n.viewerViewedState });
    after = pull.files.pageInfo.hasNextPage ? pull.files.pageInfo.endCursor : null;
  } while (after);
  return { id, files };
}

export async function markViewed(
  token: string,
  pullRequestId: string,
  paths: string[],
  fetchFn: Fetch = fetch,
): Promise<void> {
  for (let i = 0; i < paths.length; i += MARK_BATCH) {
    const batch = paths.slice(i, i + MARK_BATCH);
    const params = batch.map((_, j) => `$p${j}: String!`).join(", ");
    const fields = batch
      .map((_, j) => `m${j}: markFileAsViewed(input: { pullRequestId: $id, path: $p${j} }) { clientMutationId }`)
      .join("\n");
    const variables: Record<string, string> = { id: pullRequestId };
    batch.forEach((p, j) => (variables[`p${j}`] = p));
    await gql(token, `mutation($id: ID!, ${params}) {\n${fields}\n}`, variables, fetchFn);
  }
}

export async function viewerLogin(token: string, fetchFn: Fetch = fetch): Promise<string> {
  const data = await gql<{ viewer: { login: string } }>(token, "{ viewer { login } }", {}, fetchFn);
  return data.viewer.login;
}
