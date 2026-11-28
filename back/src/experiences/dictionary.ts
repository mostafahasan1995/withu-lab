import { type PageRequest, paginateOrAll } from '../common/pagination/paginate';
import { toApiRow } from '../common/serialization/to-api-row';
import { isId, notFoundData } from '../infra/http/problems';
import type {
  StorageAdapter,
  UploadedFile,
} from '../infra/storage/storage.types';

interface NamedRow {
  id: string;
  name: string;
  image?: string | null;
}

/** The part of a Prisma delegate the dictionaries use. */
export interface NamedDelegate {
  findMany(args?: object): Promise<NamedRow[]>;
  count(args?: object): Promise<number>;
  findUnique(args: { where: { id: string } }): Promise<NamedRow | null>;
  create(args: { data: object }): Promise<NamedRow>;
  update(args: { where: { id: string }; data: object }): Promise<NamedRow>;
  delete(args: { where: { id: string } }): Promise<NamedRow>;
}

interface Options {
  /** Row columns the old model hid. */
  hidden: string[];
  /** Folder of the row's image; rows without images leave it out. */
  imageFolder?: string;
}

/**
 * A small admin dictionary of experiences (categories, features, languages,
 * exceptions): a name, sometimes an image, and the usual CRUD.
 */
export class Dictionary {
  constructor(
    private readonly rows: NamedDelegate,
    private readonly storage: StorageAdapter,
    private readonly options: Options,
  ) {}

  private present(row: NamedRow) {
    return toApiRow(row, this.options.hidden);
  }

  async all() {
    const rows = await this.rows.findMany({ orderBy: { createdAt: 'asc' } });
    return rows.map((row) => this.present(row));
  }

  paged(page: PageRequest, search?: string) {
    const where = search
      ? { name: { contains: search, mode: 'insensitive' } }
      : {};
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.rows.findMany({
            where,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            skip,
            take,
          })
        ).map((row) => this.present(row)),
      () => this.rows.count({ where }),
      page,
    );
  }

  async add(name: string, image?: UploadedFile) {
    const path = await this.save(image);
    const row = await this.rows.create({
      data: { name, ...(path ? { image: path } : {}) },
    });
    return this.present(row);
  }

  async update(id: string, name?: string, image?: UploadedFile) {
    const current = await this.require(id);
    const path = await this.save(image);
    const row = await this.rows.update({
      where: { id },
      data: { name, ...(path ? { image: path } : {}) },
    });
    if (path && current.image) {
      await this.storage.delete(current.image);
    }
    return this.present(row);
  }

  async remove(id: string) {
    const row = await this.require(id);
    await this.rows.delete({ where: { id } });
    if (row.image) {
      await this.storage.delete(row.image);
    }
    return this.present(row);
  }

  private async require(id: string): Promise<NamedRow> {
    const row = isId(id) ? await this.rows.findUnique({ where: { id } }) : null;
    if (!row) {
      throw notFoundData();
    }
    return row;
  }

  private async save(image?: UploadedFile): Promise<string | null> {
    return image && this.options.imageFolder
      ? this.storage.save(image, this.options.imageFolder)
      : null;
  }
}
