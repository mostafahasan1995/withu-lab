import { Module } from '@nestjs/common';
import { AccountingModule } from '../accounting/accounting.module';
import { ProductExcelController } from './excel/product-excel.controller';
import { ProductExcelService } from './excel/product-excel.service';
import {
  ProductBrandsController,
  ProductCategoriesController,
  ProductUnitsController,
  SuppliersController,
} from './lookups/lookups.controller';
import { LookupsService } from './lookups/lookups.service';
import { ProductsController } from './products/products.controller';
import { ProductsService } from './products/products.service';
import { StockingController } from './stocking/stocking.controller';
import { StockingService } from './stocking/stocking.service';
import { WarehouseInsightsService } from './warehouses/warehouse-insights.service';
import { WarehousesController } from './warehouses/warehouses.controller';
import { WarehousesService } from './warehouses/warehouses.service';

/** ERP inventory: warehouses, products with their lookups, stock counts and the product Excel sheet. */
@Module({
  imports: [AccountingModule],
  controllers: [
    ProductCategoriesController,
    ProductBrandsController,
    ProductUnitsController,
    SuppliersController,
    WarehousesController,
    ProductsController,
    StockingController,
    ProductExcelController,
  ],
  providers: [
    LookupsService,
    WarehousesService,
    WarehouseInsightsService,
    ProductsService,
    StockingService,
    ProductExcelService,
  ],
})
export class WarehouseModule {}
