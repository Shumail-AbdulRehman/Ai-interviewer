import type { ReactElement, ReactNode } from "react";
import { QueryClient, QueryClientProvider, type QueryKey } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";

/** Draws one page at an address with the answers the server would have given. An Error is a failed request. */
export function renderPage({ path, at, element, children, data }: {
  path: string;
  at: string;
  element: ReactElement;
  children?: ReactNode;
  data: readonly (readonly [QueryKey, unknown])[];
}) {
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
  for (const [key, value] of data) {
    client.setQueryData(key, value instanceof Error ? {} : value);
    if (value instanceof Error) client.getQueryCache().find({ queryKey: key })?.setState({ data: undefined, error: value, status: "error" });
  }
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[at]}><Routes><Route path={path} element={element}>{children}</Route></Routes></MemoryRouter>
    </QueryClientProvider>,
  );
}

/** The words a person reads, without tags. */
export function textOf(html: string) {
  return html.replace(/<[^>]+>/g, " ").replaceAll("&#x27;", "'").replaceAll("&quot;", '"').replaceAll("&amp;", "&").replace(/\s+/g, " ").trim();
}
