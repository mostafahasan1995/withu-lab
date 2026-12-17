import {
  UnitAdminDecision,
  UnitStatus,
  type Prisma,
} from '../../generated/prisma/client';

/**
 * A unit the public stays search lists (`displayActiveUnits`): active, accepted by an admin,
 * complete, not deleted, on a complete property of an owner who is not deleted. The favourite
 * lists and the recently viewed units show only these too.
 */
export const LISTED_UNIT = {
  deletedAt: null,
  status: UnitStatus.active,
  // Only units an admin accepted are public, whatever their status says.
  acceptByAdmin: UnitAdminDecision.accepted,
  isComplete: true,
  property: {
    is: {
      deletedAt: null,
      isComplete: true,
      user: { is: { deletedAt: null } },
    },
  },
} satisfies Prisma.UnitWhereInput;
