import { Injectable } from '@nestjs/common';
import { ruleFailure } from '../../common/validation/rule-failure';
import { isUuid } from '../../common/validation/is-uuid';
import { PrismaService } from '../../prisma/prisma.service';

type Table =
  | 'unit_types'
  | 'unit_categories'
  | 'type_hostings'
  | 'all_features'
  | 'unit_main_infos'
  | 'unit_main_descriptions'
  | 'long_prices'
  | 'properties'
  | 'entry_methods'
  | 'exceptions'
  | 'units';

/** `[field path, table, value]`: Laravel `exists:<table>,id`. Absent and empty values are skipped (`sometimes`). */
export type ExistsRule = [path: string, table: Table, id: unknown];

/** Laravel `exists:<table>,id` checks, reported in the route's validation style. */
@Injectable()
export class References {
  constructor(private readonly prisma: PrismaService) {}

  /** Throws one `exists` failure listing every path whose id is not in its table. */
  async require(rules: ExistsRule[]): Promise<void> {
    const failed = new Set<string>();
    for (const [path, table, id] of rules) {
      // Laravel does not run `exists` on empty values.
      if (
        id !== undefined &&
        id !== null &&
        id !== '' &&
        !(await this.has(table, id))
      ) {
        failed.add(path);
      }
    }
    if (failed.size) {
      throw ruleFailure([...failed], 'exists');
    }
  }

  async has(table: Table, id: unknown): Promise<boolean> {
    if (typeof id !== 'string' || !isUuid(id)) {
      return false;
    }
    return (await this.count(table, id)) > 0;
  }

  private count(table: Table, id: string): Promise<number> {
    const where = { id };
    const p = this.prisma;
    switch (table) {
      case 'unit_types':
        return p.unitType.count({ where });
      case 'unit_categories':
        return p.unitCategory.count({ where });
      case 'type_hostings':
        return p.typeHosting.count({ where });
      case 'all_features':
        return p.allFeature.count({ where });
      case 'unit_main_infos':
        return p.unitMainInfo.count({ where });
      case 'unit_main_descriptions':
        return p.unitMainDescription.count({ where });
      case 'long_prices':
        return p.longPrice.count({ where });
      case 'properties':
        return p.property.count({ where });
      case 'entry_methods':
        return p.entryMethod.count({ where });
      case 'exceptions':
        return p.exception.count({ where });
      case 'units':
        return p.unit.count({ where });
    }
  }
}
