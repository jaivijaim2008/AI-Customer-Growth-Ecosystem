import overviewRaw from "@/data/overview.json";
import customersRaw from "@/data/customers.json";
import productsRaw from "@/data/products.json";
import forecastRaw from "@/data/forecast.json";
import aiRaw from "@/data/ai.json";
import metaRaw from "@/data/meta.json";
import extrasRaw from "@/data/extras.json";
import richRaw from "@/data/rich.json";
import type {
  AiData,
  CustomersData,
  ExtrasData,
  ForecastData,
  MetaData,
  OverviewData,
  ProductsData,
  RichData,
} from "@/types/analytics";

export const overviewData = overviewRaw as OverviewData;
export const customersData = customersRaw as CustomersData;
export const productsData = productsRaw as ProductsData;
export const forecastData = forecastRaw as ForecastData;
export const aiData = aiRaw as AiData;
export const metaData = metaRaw as MetaData;
export const extrasData = extrasRaw as ExtrasData;
export const richData = richRaw as RichData;
