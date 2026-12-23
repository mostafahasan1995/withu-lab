import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { AUTH_ACTORS } from '../auth/guards/actor-auth.guard';
import { AccountingModule } from './accounting.module';

type Ctor = new (...args: never[]) => object;

/** Every route the module serves as `METHOD path` (a handler with several paths gives several lines). */
function routesOf(controller: Ctor): string[] {
  const base = Reflect.getMetadata(PATH_METADATA, controller) as string;
  const proto = controller.prototype as Record<string, unknown>;
  return Object.getOwnPropertyNames(proto).flatMap((name) => {
    const handler = proto[name] as object;
    const method = Reflect.getMetadata(METHOD_METADATA, handler) as
      RequestMethod | undefined;
    if (method === undefined) return [];
    const paths = [
      Reflect.getMetadata(PATH_METADATA, handler),
    ].flat() as string[];
    return paths.map(
      (path) =>
        `${RequestMethod[method]} ${[base, path].join('/').replace(/\/+/g, '/').replace(/\/$/, '')}`,
    );
  });
}

const ROOT = 'business/ERP/Accounting';
const COA = `${ROOT}/COA`;
const TREE = `${COA}/account-tree`;
const INVOICES = `${ROOT}/accountingInvoice`;

/** The routes of docs/api/accounting.md that this module serves (optional `{x?}` listed with and without). */
const EXPECTED = [
  'GET business/taxes',
  'GET business/export',
  `GET ${TREE}/index`,
  `GET ${TREE}/add/available-accounts`,
  `GET ${TREE}/add/account-info/:account_id`,
  `GET ${TREE}/add/account-info`,
  `POST ${TREE}/add`,
  `GET ${TREE}/show/:account_id`,
  `GET ${TREE}/show`,
  `GET ${TREE}/update/details/:account_id`,
  `GET ${TREE}/update/details`,
  `PUT ${TREE}/update/:account_id`,
  `PUT ${TREE}/update`,
  `DELETE ${TREE}/delete/:account_id`,
  `DELETE ${TREE}/delete`,
  `GET ${TREE}/move/required-data/:account_id`,
  `GET ${TREE}/move/required-data`,
  `POST ${TREE}/move`,
  `PUT ${TREE}/update-speed/name/:account_id`,
  `PUT ${TREE}/update-speed/name`,
  `GET ${TREE}/update-speed/type/get/:account_id`,
  `GET ${TREE}/update-speed/type/get`,
  `PUT ${TREE}/update-speed/type/:account_id`,
  `PUT ${TREE}/update-speed/type`,
  `PUT ${TREE}/update-speed/description/:account_id`,
  `PUT ${TREE}/update-speed/description`,
  `GET ${TREE}/export`,
  `GET ${TREE}/export/template/:num_row`,
  `POST ${TREE}/import`,
  `GET ${TREE}/archive/get`,
  `GET ${COA}/journals`,
  `POST ${COA}/journals`,
  `GET ${COA}/journals/:id`,
  `PUT ${COA}/journals/:id`,
  `PATCH ${COA}/journals/:id`,
  `DELETE ${COA}/journals/:id`,
  `GET ${COA}/manual-journals`,
  `DELETE ${COA}/manual-journals/:id`,
  `GET ${COA}/JournalsEasy`,
  `POST ${COA}/JournalsEasy`,
  `PUT ${COA}/JournalsEasy/:id`,
  `PATCH ${COA}/JournalsEasy/:id`,
  `GET ${COA}/JournalEasyTypes`,
  `GET ${COA}/JournalEasyTypes/:type`,
  `POST ${ROOT}/financialBond`,
  `GET ${ROOT}/financialBond`,
  `GET ${ROOT}/financialBond/:id`,
  `DELETE ${ROOT}/financialBond/:id`,
  `PUT ${ROOT}/financialBond/:id`,
  `POST ${INVOICES}/purchases`,
  `GET ${INVOICES}/purchases`,
  `GET ${INVOICES}/purchases/:id`,
  `DELETE ${INVOICES}/purchases/:id`,
  `PUT ${INVOICES}/purchases/:id`,
  `POST ${INVOICES}/returned`,
  `GET ${INVOICES}/returned`,
  `GET ${INVOICES}/returned/:id`,
  `GET ${INVOICES}/export3`,
  `POST ${INVOICES}/import`,
  `GET ${INVOICES}/export`,
  `POST ${INVOICES}/creditorNotice`,
  `GET ${INVOICES}/productInvoices/:invoiceId`,
  `GET ${INVOICES}/payment-terms`,
  `POST ${ROOT}/billPayments`,
  `GET ${ROOT}/billPayments`,
  `GET ${ROOT}/billPayments/:id`,
  `POST ${ROOT}/pledge`,
  `GET ${ROOT}/pledge`,
  `GET ${ROOT}/pledge/:id`,
  `DELETE ${ROOT}/pledge/:id`,
  `GET ${ROOT}/fixedAssetsCategory`,
  `POST ${ROOT}/fixedAssetsCategory`,
  `PUT ${ROOT}/fixedAssetsCategory/:id`,
  `GET ${ROOT}/fixedAssets`,
  `POST ${ROOT}/fixedAssets`,
  `PUT ${ROOT}/fixedAssets/:id`,
  `GET ${ROOT}/settings/general-settings`,
  `POST ${ROOT}/settings/general-settings`,
  `POST ${ROOT}/settings/salesAndReturnPolicy`,
  `GET ${ROOT}/settings/payment-account`,
  `PUT ${ROOT}/settings/payment-account/update`,
  `GET ${ROOT}/cost-center`,
  `POST ${ROOT}/cost-center`,
  `PUT ${ROOT}/cost-center/:id`,
  `PUT ${ROOT}/cost-center`,
  `DELETE ${ROOT}/cost-center/:id`,
  `DELETE ${ROOT}/cost-center`,
];

const NOT_PORTED = [
  `DELETE ${TREE}/archive/purge`,
  `POST ${TREE}/archive/restore`,
  `GET ${COA}/JournalsEasy/:id`,
  `DELETE ${COA}/JournalsEasy/:id`,
  `DELETE ${INVOICES}/returned/:id`,
];

describe('accounting routes', () => {
  const controllers = Reflect.getMetadata(
    'controllers',
    AccountingModule,
  ) as Ctor[];
  const actual = controllers.flatMap(routesOf);

  it('serves the routes of docs/api/accounting.md (except the ones that crashed in the old API)', () => {
    expect([...actual].sort()).toEqual([...EXPECTED].sort());
    for (const route of NOT_PORTED) {
      expect(actual).not.toContain(route);
    }
  });

  it('requires a business login on every controller', () => {
    for (const controller of controllers) {
      expect(Reflect.getMetadata(AUTH_ACTORS, controller)).toEqual([
        'business',
      ]);
    }
  });
});
