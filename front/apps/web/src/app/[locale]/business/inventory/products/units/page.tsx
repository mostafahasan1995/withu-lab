import {
  LookupRoutePage,
  lookupMetadata,
  type LookupRouteProps,
} from "@/components/business/product-settings/lookup-page";

export const generateMetadata = lookupMetadata("units");

/** The owner's units (الوحدات, design 00, 03, 06, 09). */
export default function UnitsPage(props: LookupRouteProps) {
  return <LookupRoutePage kind="units" {...props} />;
}
