import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvironmentVariables, ZatcaEnv } from '../config/env.validation';

// ZATCA-VERIFY: gateway paths per environment (taken from the old prototype and the public portal docs).
const GATEWAY = 'https://gw-fatoora.zatca.gov.sa/e-invoicing';
const PATHS: Record<ZatcaEnv, string> = {
  [ZatcaEnv.Sandbox]: `${GATEWAY}/developer-portal`,
  [ZatcaEnv.Simulation]: `${GATEWAY}/simulation`,
  [ZatcaEnv.Production]: `${GATEWAY}/core`,
};

/** ZATCA settings of the deployment (from the environment). */
@Injectable()
export class ZatcaConfig {
  constructor(
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  get environment(): ZatcaEnv {
    return this.config.get('ZATCA_ENV', { infer: true });
  }

  get baseUrl(): string {
    const custom = this.config.get('ZATCA_BASE_URL', { infer: true });
    return (custom ?? PATHS[this.environment]).replace(/\/+$/, '');
  }

  get encryptionKey(): string {
    return this.config.get('ZATCA_ENCRYPTION_KEY', { infer: true });
  }
}
