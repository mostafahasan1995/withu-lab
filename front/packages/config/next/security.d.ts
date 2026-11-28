export type AppName = "web" | "admin";

export declare function createNonce(): string;

export declare function buildCsp(options: { nonce: string; app: AppName; dev?: boolean }): string;

export declare function staticSecurityHeaders(app: AppName): { key: string; value: string }[];
