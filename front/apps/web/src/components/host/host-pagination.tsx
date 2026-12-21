"use client";

import { Pagination } from "@/components/stays/pagination";
import { hostPageHref, type HostPageState } from "@/lib/hosts/host-profile";

/** The stays page's numbered pages for «عقارات المضيف» (keeps the search and the stay link). */
export function HostPagination({
  path,
  state,
  count,
}: {
  /** The page's path without the locale (`/hosts/<id>`). */
  path: string;
  state: HostPageState;
  count: number;
}) {
  return (
    <Pagination
      className="mt-8"
      page={state.page}
      count={count}
      hrefOf={(page) => hostPageHref(path, { ...state, page })}
    />
  );
}
