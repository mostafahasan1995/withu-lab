import {
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { AuthContext, AuthRequest } from '../auth/accounts';
import { Actor } from '../auth/actor';
import {
  ADMIN_MORPH_TYPE,
  BUSINESS_MORPH_TYPE,
  ORDINARY_MORPH_TYPE,
} from '../common/morph-types';

/** Who is chatting: the morph type and id stored in `chat_participants` and `messages`. */
export interface ChatActor {
  type: string;
  id: string;
}

const MORPH_TYPES: Partial<Record<Actor, string>> = {
  business: BUSINESS_MORPH_TYPE,
  ordinary: ORDINARY_MORPH_TYPE,
  admin: ADMIN_MORPH_TYPE,
};

export function chatActorOf(auth: AuthContext | undefined): ChatActor {
  const type = auth && MORPH_TYPES[auth.actor];
  if (!auth || !type) {
    throw new ForbiddenException();
  }
  return { type, id: auth.user.id };
}

export const sameActor = (a: ChatActor, b: ChatActor): boolean =>
  a.type === b.type && a.id === b.id;

/** The chat actor of the authenticated request. */
export const Member = createParamDecorator(
  (_data: unknown, context: ExecutionContext): ChatActor =>
    chatActorOf(context.switchToHttp().getRequest<AuthRequest>().auth),
);
