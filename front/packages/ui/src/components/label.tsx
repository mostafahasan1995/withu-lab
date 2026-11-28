import type { ComponentProps } from "react";
import { cn } from "../lib/cn";

/** Pass `htmlFor` with the id of the field. */
export function Label({ className, ...props }: ComponentProps<"label">) {
  return <label className={cn("text-sm font-medium leading-none", className)} {...props} />;
}
