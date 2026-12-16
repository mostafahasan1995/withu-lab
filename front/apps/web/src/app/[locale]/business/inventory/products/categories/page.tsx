import {
  LookupRoutePage,
  lookupMetadata,
  type LookupRouteProps,
} from "@/components/business/product-settings/lookup-page";

export const generateMetadata = lookupMetadata("categories");

/** The owner's categories (الفئات, design 01, 04, 07, 10). */
export default function CategoriesPage(props: LookupRouteProps) {
  return <LookupRoutePage kind="categories" {...props} />;
}
