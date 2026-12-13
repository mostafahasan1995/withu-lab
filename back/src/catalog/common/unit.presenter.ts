import { Inject, Injectable } from '@nestjs/common';
import { I18nContext } from 'nestjs-i18n';
import { toApiRow } from '../../common/serialization/to-api-row';
import type {
  AllFeature,
  AllFeatureUnitPivot,
  Deal,
  Exception,
  ExceptionUnitPivot,
  Image,
  LongPrice,
  LongPriceUnitPivot,
  Offer,
  Price,
  PriceLastWeek,
  Property,
  PropertyLocation,
  Service,
  TypeHosting,
  Unit,
  UnitCategory,
  UnitMainDescreptionPivot,
  UnitMainDescription,
  UnitMainInfo,
  UnitMainInfoPivot,
  UnitServicePivot,
  UnitType,
} from '../../generated/prisma/client';
import {
  TRANSLATION_FILES,
  type TranslationFiles,
} from '../../infra/translation';
import {
  pivot,
  presentCategory,
  presentDeal,
  presentException,
  presentImage,
  presentLongPrice,
  presentMainDescription,
  presentOffer,
  presentPrice,
  presentPriceLastWeek,
  presentService,
  presentType,
  presentTypeHosting,
} from './row-presenters';
import { flag, timeToString, trimDecimal } from './values';

export type PropertyBrief = Pick<
  Property,
  'id' | 'name' | 'userId' | 'isComplete' | 'translateFilePath'
> &
  Partial<Property> & {
    location?: PropertyLocation | null;
    /** Extra keys added to the old `user` relation (`reviews`, `terms_conditions_user`). */
    user?: Record<string, unknown> | null;
  };

export interface UnitRelations {
  property: PropertyBrief | null;
  category: UnitCategory | null;
  unitType: UnitType | null;
  typeHosting: TypeHosting | null;
  price: Price | null;
  priceLastWeek: PriceLastWeek[];
  longTimePrices: (LongPriceUnitPivot & { longPrice: LongPrice | null })[];
  features: (AllFeatureUnitPivot & { allFeature: AllFeature | null })[];
  mainDescriptions: (UnitMainDescreptionPivot & {
    unitMainDescription: UnitMainDescription;
  })[];
  services: (UnitServicePivot & { service: Service | null })[];
  exceptions: (ExceptionUnitPivot & { exception: Exception })[];
  mainInfos: (UnitMainInfoPivot & { unitMainInfo: UnitMainInfo })[];
  offers: Offer[];
  latestDeal: Deal | null;
  images: Image[];
}

export type UnitRow = Unit & Partial<UnitRelations>;

/** How `long_time_prices` is shaped (the old code reshaped it differently per route). */
export type LongPriceFormat =
  | 'raw' // LongPrice + pivot
  | 'search' // {id, name, price}
  | 'pivot' // {id, name, price: {unit_id, long_price_id, price}}
  | 'described'; // {id, name, description, price}

export interface UnitFormat {
  longPrices?: LongPriceFormat;
  /** `[{id, name, image, count}]` (default) or the raw model with its pivot. */
  mainInfo?: 'simple' | 'raw';
  /** `main_items` (full rows) or `main_descreption` (names only, as the admin property list). */
  mainDescriptions?: 'items' | 'names';
}

const UNIT_RELATION_KEYS = [
  'property',
  'category',
  'unitType',
  'typeHosting',
  'entryMethod',
  'price',
  'priceLastWeek',
  'longTimePrices',
  'features',
  'exceptions',
  'mainInfos',
  'mainDescriptions',
  'services',
  'blockedDates',
  'favorites',
  'reviews',
  'complaints',
  'offers',
  'deals',
  'reservedUnits',
  'unitsChats',
  'latestDeal',
  'images',
];

const UNIT_SPECIAL_KEYS = [
  'createdAt',
  'updatedAt',
  'mainImage',
  'deposit',
  'accessTime',
  'leavingTime',
  'isComplete',
  'numUnit',
  'acceptByAdmin',
];

/** Eloquent `integer` cast of a text column. */
/** `num_unit`: a number when it is only digits (old integer cast), else the text ("12A", "A-1"). */
const asInteger = (value: string | null): number | string | null => {
  if (value === null) {
    return null;
  }
  return /^\d+$/.test(value.trim()) ? Number.parseInt(value, 10) : value;
};

/** Turns Prisma rows into the JSON the old Eloquent models produced. */
@Injectable()
export class UnitPresenter {
  constructor(
    @Inject(TRANSLATION_FILES) private readonly files: TranslationFiles,
  ) {}

  /** Old accessor `translated_data` of `Unit`, `Property` and `PropertyLocation`. */
  async translated(
    path: string | null,
    id: string,
  ): Promise<Record<string, string> | null> {
    if (!path) {
      return null;
    }
    const lang = I18nContext.current()?.lang ?? 'ar';
    return this.files.read(path, id, lang).catch(() => null);
  }

  async location(row: PropertyLocation) {
    return {
      ...toApiRow(row, ['createdAt', 'updatedAt']),
      translated_data: await this.translated(row.translateFilePath, row.id),
    };
  }

  /** `Property` model; `units` and `user` are presented when loaded. */
  async property(
    row: PropertyBrief & { units?: UnitRow[] },
    format: UnitFormat = {},
  ) {
    const { location, user, units, ...scalars } = row;
    return {
      ...toApiRow(scalars, ['createdAt', 'updatedAt', 'isComplete', 'userId']),
      is_complete: flag(row.isComplete),
      user_id: row.userId,
      translated_data: await this.translated(row.translateFilePath, row.id),
      ...(location !== undefined && {
        location: location ? await this.location(location) : null,
      }),
      ...(user !== undefined && { user }),
      ...(units !== undefined && {
        units: await Promise.all(units.map((unit) => this.unit(unit, format))),
      }),
    };
  }

  async unit(row: UnitRow, format: UnitFormat = {}) {
    const hidden = [...UNIT_RELATION_KEYS, ...UNIT_SPECIAL_KEYS];
    const out: Record<string, unknown> = {
      ...toApiRow(row, hidden),
      'main-image': row.mainImage,
      deposit: trimDecimal(row.deposit),
      access_time: timeToString(row.accessTime),
      leaving_time: timeToString(row.leavingTime),
      is_complete: flag(row.isComplete),
      num_unit: asInteger(row.numUnit),
      accept_by_admin: row.acceptByAdmin === null ? null : true,
      translated_data: await this.translated(row.translateFilePath, row.id),
    };
    this.addRelations(out, row, format);
    if (row.property !== undefined) {
      out.property = row.property ? await this.property(row.property) : null;
    }
    return out;
  }

  private addRelations(
    out: Record<string, unknown>,
    row: UnitRow,
    format: UnitFormat,
  ): void {
    if (row.category !== undefined) {
      out.category = row.category && presentCategory(row.category);
    }
    if (row.unitType !== undefined) {
      out.unit_type = row.unitType && presentType(row.unitType);
    }
    if (row.typeHosting !== undefined) {
      out.type_hosting = row.typeHosting && presentTypeHosting(row.typeHosting);
    }
    if (row.price !== undefined) {
      out.price = row.price && presentPrice(row.price);
    }
    if (row.priceLastWeek) {
      out.price_last_week = row.priceLastWeek.map(presentPriceLastWeek);
    }
    if (row.longTimePrices) {
      out.long_time_prices = formatLongPrices(
        row.longTimePrices,
        format.longPrices ?? 'raw',
      );
    }
    if (row.features) {
      out.features = row.features.flatMap(({ allFeature, unitId, ...link }) =>
        allFeature
          ? [
              {
                id: allFeature.id,
                name: allFeature.name,
                type: allFeature.type,
                image_url: allFeature.imageUrl,
                ...pivot({
                  unit_id: unitId,
                  all_feature_id: link.allFeatureId,
                }),
              },
            ]
          : [],
      );
    }
    if (row.mainDescriptions && format.mainDescriptions === 'names') {
      out.main_descreption = row.mainDescriptions.map((link) => ({
        name: link.unitMainDescription.name,
        ...pivot({
          unit_id: link.unitId,
          unit_main_description_id: link.unitMainDescriptionId,
        }),
      }));
    } else if (row.mainDescriptions) {
      out.main_items = row.mainDescriptions.map((link) => ({
        ...presentMainDescription(link.unitMainDescription),
        ...pivot({
          unit_id: link.unitId,
          unit_main_description_id: link.unitMainDescriptionId,
        }),
      }));
    }
    if (row.services) {
      out.additional_services = row.services.flatMap((link) =>
        link.service
          ? [
              {
                ...presentService(link.service),
                ...pivot({
                  unit_id: link.unitId,
                  service_id: link.serviceId,
                }),
              },
            ]
          : [],
      );
    }
    if (row.exceptions) {
      out.exceptions = row.exceptions.map((link) => ({
        ...presentException(link.exception),
        ...pivot({ unit_id: link.unitId, exception_id: link.exceptionId }),
      }));
    }
    if (row.mainInfos) {
      out.get_main_infofor_unit = row.mainInfos.map((link) =>
        format.mainInfo === 'raw'
          ? {
              ...toApiRow(link.unitMainInfo, ['createdAt', 'updatedAt']),
              ...pivot({
                unit_id: link.unitId,
                unit_main_info_id: link.unitMainInfoId,
                count: link.count,
              }),
            }
          : {
              id: link.unitMainInfo.id,
              name: link.unitMainInfo.name,
              image: link.unitMainInfo.image,
              count: link.count,
            },
      );
    }
    if (row.offers) {
      out.offer = row.offers.map(presentOffer);
    }
    if (row.latestDeal !== undefined) {
      out.latest_deal = row.latestDeal && presentDeal(row.latestDeal);
    }
    if (row.images) {
      out.images = row.images.map(presentImage);
    }
  }
}

function formatLongPrices(
  links: (LongPriceUnitPivot & { longPrice: LongPrice | null })[],
  format: LongPriceFormat,
): Record<string, unknown>[] {
  return links.flatMap((link): Record<string, unknown>[] => {
    const longPrice = link.longPrice;
    if (!longPrice) {
      return [];
    }
    const price = Number(link.price);
    const linkRow = {
      unit_id: link.unitId,
      long_price_id: link.longPriceId,
      price,
    };
    switch (format) {
      case 'search':
        return [{ id: longPrice.id, name: longPrice.name, price }];
      case 'pivot':
        return [{ id: longPrice.id, name: longPrice.name, price: linkRow }];
      case 'described':
        return [
          {
            id: longPrice.id,
            name: longPrice.name,
            description: longPrice.description,
            price,
          },
        ];
      case 'raw':
        return [{ ...presentLongPrice(longPrice), ...pivot(linkRow) }];
    }
  });
}
