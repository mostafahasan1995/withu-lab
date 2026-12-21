import {
  LookupRoutePage,
  lookupMetadata,
  type LookupRouteProps,
} from "@/components/business/product-settings/lookup-page";

export const generateMetadata = lookupMetadata("brands");

/** The owner's brands (العلامات التجارية, design 02, 05, 08, 11). */
export default function BrandsPage(props: LookupRouteProps) {
  return <LookupRoutePage kind="brands" {...props} />;
}
