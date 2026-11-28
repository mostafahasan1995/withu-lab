/** Account types of the backend (`aud` claim of its JWT). */
export const ACTORS = ["admin", "employee", "business", "ordinary"] as const;
export type Actor = (typeof ACTORS)[number];

/** Which app may hold a session of which actor. The admin app never accepts web accounts. */
export const APP_ACTORS = {
  web: ["business", "ordinary"],
  admin: ["admin", "employee"],
} as const satisfies Record<string, readonly Actor[]>;

export type AppName = keyof typeof APP_ACTORS;
export type ActorOf<A extends AppName> = (typeof APP_ACTORS)[A][number];

export function isActorAllowed(app: AppName, actor: unknown): actor is Actor {
  return (APP_ACTORS[app] as readonly unknown[]).includes(actor);
}
