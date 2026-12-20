export interface MonthlyPoint {
  month: string;
  label: string;
  gross: number;
  returned: number;
  net: number;
  orders: number;
  completedOrders: number;
}

export interface ForecastPoint {
  month: string;
  label: string;
  forecast: number;
  model: string;
}

export interface SegmentProfile {
  cluster: number;
  label: string;
  customers: number;
  share: number;
  avgRecency: number;
  medianRecency: number;
  avgFrequency: number;
  medianFrequency: number;
  avgMonetary: number;
  medianMonetary: number;
  totalValue: number;
  avgValue: number;
  medianValue: number;
  valueShare: number;
  repeatCustomers: number;
  repeatShare: number;
}

export interface DecileRow {
  decile: number;
  customers: number;
  totalValue: number;
  avgValue: number;
  medianValue: number;
  avgFrequency: number;
  avgOrderValue: number;
  repeatCustomers: number;
  valueShare: number;
  repeatShare: number;
}

export interface OverviewData {
  dataStart: string;
  dataEnd: string;
  snapshotDate: string;
  kpis: {
    grossCompletedRevenue: number;
    returnedRevenue: number;
    netRevenue: number;
    completedItems: number;
    returnedItems: number;
    estimatedGrossProfit: number;
    totalCustomers: number;
    qualifyingBuyers: number;
    qualifyingOrders: number;
    repeatCustomers: number;
    repeatRate: number;
    avgOrdersPerCustomer: number;
    totalHistoricalValue: number;
    last12Gross: number;
    partialMonth: {
      month: string;
      recordedDays: number;
      gross: number;
      net: number;
    };
    returnShareOfGross: number;
  };
  monthly: MonthlyPoint[];
  forecast: ForecastPoint[];
  segments: SegmentProfile[];
  deciles: DecileRow[];
}

export interface CustomersData {
  kpis: {
    totalCustomers: number;
    buyers: number;
    buyerPenetration: number;
    repeatCustomers: number;
    repeatRate: number;
    avgValuePerBuyer: number;
    medianValuePerBuyer: number;
    totalHistoricalValue: number;
    avgOrderValue: number;
    avgOrdersPerCustomer: number;
  };
  clusters: SegmentProfile[];
  deciles: DecileRow[];
  concentration: { valueShare: number; customers: number; populationShare: number }[];
  clusterDeciles: { cluster: number; decile: number; customers: number; avgValue: number }[];
  intervalHistogram: Record<string, { bin: string; orders: number; share: number }[]>;
  intervalMetrics: {
    repeatOrderIntervals: number;
    meanDays: number;
    medianDays: number;
    p75Days: number;
    p90Days: number;
  };
  orderFrequency: {
    qualifying_orders: number;
    customer_count: number;
    customer_share_pct: number;
  }[];
  newReturning: {
    month: string;
    active: number;
    new: number;
    returning: number;
    returningShare: number;
  }[];
}

export interface ProductsData {
  kpis: {
    completedRevenue: number;
    returnedRevenue: number;
    netRevenue: number;
    estGrossProfit: number;
    grossMarginPct: number;
    returnedUnitShare: number;
    categories: number;
    brands: number;
    products: number;
  };
  departments: {
    department: string;
    products: number;
    sellingProducts: number;
    units: number;
    returnedUnits: number;
    completedRevenue: number;
    returnedRevenue: number;
    netRevenue: number;
    estGrossProfit: number;
    marginPct: number;
    returnedUnitShare: number;
    revenueShare: number;
    completedOrders: number;
    returnedOrders: number;
  }[];
  categories: {
    department: string;
    category: string;
    completedRevenue: number;
    returnedRevenue: number;
    netRevenue: number;
    estGrossProfit: number;
    marginPct: number;
    returnedUnitShare: number;
    revenueShare: number;
    products: number;
    units: number;
  }[];
  brands: {
    department: string;
    brand: string;
    completedRevenue: number;
    returnedRevenue: number;
    estGrossProfit: number;
    marginPct: number | null;
    products: number;
  }[];
  rules: {
    antecedent: string;
    recommended: string;
    supportCount: number;
    confidencePct: number;
    lift: number;
  }[];
}

export interface ForecastData {
  kpis: {
    model: string;
    wape: number;
    mae: number;
    rmse: number;
    testStart: string;
    testEnd: string;
    testMonths: number;
    trainMonths: number;
    nextSixTotal: number;
    nextSixAvg: number;
  };
  history: MonthlyPoint[];
  daily: { date: string; gross: number; net: number; orders: number }[];
  forecast: ForecastPoint[];
  models: {
    model: string;
    mae: number;
    rmse: number;
    wape: number;
    trainObs: number;
    testObs: number;
    testStart: string;
    testEnd: string;
  }[];
}

export interface AiMetricRow {
  split: string;
  model: string;
  customers: number;
  actual_future_buyer_share_pct: number | null;
  predicted_future_buyer_probability_pct: number | null;
  roc_auc: number | null;
  average_precision: number | null;
  brier_score: number | null;
  actual_total_sales: number | null;
  predicted_total_sales: number | null;
  mae: number | null;
  rmse: number | null;
  wape_pct: number | null;
  total_prediction_bias_pct: number | null;
  r2: number | null;
}

export interface AiData {
  kpis: {
    customersScored: number;
    rocAuc: number;
    averagePrecision: number;
    brier: number;
    actualBuyerShare: number;
    predictedBuyerShare: number;
    regressorWape: number;
    regressorR2: number;
    regressorBias: number;
    actualTotalSales: number;
    predictedTotalSales: number;
    highPotentialCount: number;
    meanProbability: number;
    meanExpectedSales: number;
    top100ExpectedTotal: number;
    top100MeanExpected: number;
  };
  metrics: AiMetricRow[];
  featureImportance: {
    classifier: { feature: string; raw: string; importance: number }[];
    regressor: { feature: string; raw: string; importance: number }[];
  };
  topPredicted: {
    customerId: number;
    gender: string;
    country: string;
    trafficSource: string;
    lifetimeOrders: number;
    prior12mOrders: number;
    daysSinceLastOrder: number;
    prob: number;
    salesIfBuyer: number;
    expectedSales: number;
  }[];
  probabilityHistogram: { bin: string; customers: number }[];
  scatter: { predicted: number; actual: number; buyer: number }[];
}

export interface MetaData {
  dataStart: string;
  dataEnd: string;
  snapshotDate: string;
  forecastHorizon: string;
  kmeans: { k: number; silhouette_score: number; inertia: number }[];
  dataset: {
    customers: number;
    orders: number;
    orderItems: number;
    products: number;
    days: number;
    syntheticSessions: number;
    identifiedSessions: number;
  };
}

export interface ExtrasData {
  datasetNote: string;
  rfmRepeat: {
    totalCustomers: number;
    qualifyingBuyers: number;
    nonBuyers: number;
    repeatBuyers: number;
    repeatBuyerSharePct: number;
    avgRecencyDays: number;
    avgFrequency: number;
    totalRetainedSales: number;
  };
  retentionComplete: {
    window: string;
    qualifyingCustomers: number;
    oneTimeCustomers: number;
    repeatCustomers: number;
    repeatPurchaseRatePct: number;
    avgOrdersPerCustomer: number;
  };
  orderStatusCounts: Record<string, number>;
  rfmScatter: { id: number; recency: number; frequency: number; monetary: number; cluster: number }[];
  topHistoricalCustomers: {
    rank: number;
    customerId: number;
    cluster: number;
    country: string;
    trafficSource: string;
    recency: number;
    frequency: number;
    historicalValue: number;
    avgOrderValue: number;
    repeat: boolean;
    decile: number;
  }[];
  monthlyAll: MonthlyPoint[];
  topProducts: {
    productId: number;
    department: string;
    name: string;
    brand: string;
    category: string;
    completedUnits: number;
    returnedUnits: number;
    completedRevenue: number;
    returnedRevenue: number;
    netRevenue: number;
    estGrossProfit: number;
    marginPct: number | null;
    returnedUnitShare: number;
  }[];
  cohortCompact: {
    cohort: string;
    size: number;
    values: (number | null)[];
    counts: (number | null)[];
  }[];
}

export interface RichData {
  countries: string[];
  sources: string[];
  customerCube: {
    cluster: number;
    country: string;
    source: string;
    buyers: number;
    repeatBuyers: number;
    totalValue: number;
    sumRecency: number;
    sumFrequency: number;
    sumMonetary: number;
  }[];
  nonBuyerCube: {
    country: string;
    source: string;
    nonBuyers: number;
  }[];
  valueDist: { cluster: number; bin: string; customers: number }[];
  freqDist: { cluster: number; bucket: string; buyers: number }[];
  weekday: {
    day: string;
    avgRevenue: number;
    avgNet: number;
    avgOrders: number;
    days: number;
  }[];
  daily365: {
    date: string;
    gross: number;
    returned: number;
    net: number;
    orders: number;
  }[];
  brandsTop: {
    brand: string;
    products: number;
    completedUnits: number;
    returnedUnits: number;
    completedRevenue: number;
    returnedRevenue: number;
    netRevenue: number;
    estGrossProfit: number;
    marginPct: number | null;
    returnedUnitShare: number;
  }[];
  recommendations: {
    bought: string;
    recommend: string;
    supportCount: number;
    confidencePct: number;
    lift: number;
    products: string[];
  }[];
  topProducts120: {
    productId: number;
    name: string;
    brand: string;
    category: string;
    department: string;
    completedUnits: number;
    returnedUnits: number;
    completedRevenue: number;
    returnedRevenue: number;
    netRevenue: number;
    estGrossProfit: number;
    marginPct: number | null;
    returnedUnitShare: number;
  }[];
  expectedHist: { bin: string; customers: number }[];
  aiCube: {
    country: string;
    source: string;
    customers: number;
    actualBuyers: number;
    sumProb: number;
    sumExpected: number;
    sumActual: number;
  }[];
  calibration: {
    decile: number;
    customers: number;
    predRatePct: number;
    actualRatePct: number;
    avgExpected: number;
    avgActual: number;
  }[];
  cohorts24: {
    cohort: string;
    size: number;
    values: (number | null)[];
    counts: (number | null)[];
  }[];
  newReturningFull: {
    month: string;
    active: number;
    new: number;
    returning: number;
    returningShare: number;
  }[];
}
