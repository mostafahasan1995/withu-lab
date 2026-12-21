/**
 * Card list that scrolls sideways on phones (one card and a peek of the next) and becomes a grid
 * from `sm` up. Put `cardRowItem` on each <li>.
 */
export const cardRow =
  "-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-[1.1875rem] sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4";
export const cardRowItem = "flex w-[82%] shrink-0 snap-start sm:w-auto";
