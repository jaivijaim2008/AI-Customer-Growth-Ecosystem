"""Build a compact, verified Inventory Intelligence JSON slice from existing Parquet files.

Read-only: never modifies raw/processed Parquet files or existing dashboard reports.
Outputs: web/src/data/slices/inventory.json
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
PROC = ROOT / "data" / "processed"
OUT = ROOT / "web" / "src" / "data" / "slices" / "inventory.json"
OUT.parent.mkdir(parents=True, exist_ok=True)

AS_OF_DATE = pd.Timestamp("2026-12-18 23:59:59", tz="UTC")
QUALIFYING_STATUSES = {"Complete", "Shipped", "Processing"}
AGE_BUCKETS = ["0-30", "31-60", "61-90", "90+"]


def age_bucket(days: float) -> str:
    if days <= 30:
        return "0-30"
    if days <= 60:
        return "31-60"
    if days <= 90:
        return "61-90"
    return "90+"


def short_center_name(name: str) -> str:
    if "Port Authority" in name:
        return "NY/NJ Port"
    return name.split(",")[0].strip()


def main() -> None:
    inv = pd.read_parquet(PROC / "inventory_items.parquet")
    dc = pd.read_parquet(PROC / "distribution_centers.parquet")
    prod = pd.read_parquet(PROC / "products.parquet")
    oi = pd.read_parquet(PROC / "order_items.parquet")

    # Validate relationships and duplicates
    dup_inv = int(inv["inventory_item_id"].duplicated().sum())
    missing_prod = int((~inv["product_id"].isin(set(prod["product_id"]))).sum())
    missing_dc = int((~inv["product_distribution_center_id"].isin(set(dc["distribution_center_id"]))).sum())
    future_created = int(inv["created_at_is_future"].sum())

    # Available (unsold) inventory at the validated dataset snapshot
    avail = inv[inv["sold_at"].isna() & (~inv["created_at_is_future"])].copy()
    sold_count = int(inv["sold_at"].notna().sum())

    # Compute exact age in days relative to validated AS_OF_DATE (never computer clock!)
    avail["age_days"] = (AS_OF_DATE - avail["created_at"]).dt.total_seconds() / 86400.0
    avail["age_days"] = avail["age_days"].clip(lower=0.0)
    avail["age_bucket"] = np.where(
        avail["age_days"] <= 30,
        "0-30",
        np.where(avail["age_days"] <= 60, "31-60", np.where(avail["age_days"] <= 90, "61-90", "90+")),
    )

    # Enrich available inventory with products + distribution centers
    prod_cols = ["product_id", "name_for_analysis", "brand_for_analysis", "category", "department", "retail_price", "cost"]
    prod_slim = prod[prod_cols].rename(columns={"cost": "prod_cost"})
    avail = avail.merge(prod_slim, on="product_id", how="left")
    avail = avail.merge(
        dc[["distribution_center_id", "name"]].rename(
            columns={"distribution_center_id": "product_distribution_center_id", "name": "center_name"}
        ),
        on="product_distribution_center_id",
        how="left",
    )

    # Qualifying demand windows (last 30 & 90 days ending AS_OF_DATE)
    oi_valid = oi[oi["status"].isin(QUALIFYING_STATUSES) & (~oi["created_at_is_future"])].copy()
    d30_start = AS_OF_DATE - pd.Timedelta(days=30)
    d90_start = AS_OF_DATE - pd.Timedelta(days=90)
    oi_30 = oi_valid[(oi_valid["created_at"] > d30_start) & (oi_valid["created_at"] <= AS_OF_DATE)]
    oi_90 = oi_valid[(oi_valid["created_at"] > d90_start) & (oi_valid["created_at"] <= AS_OF_DATE)]

    sold_30 = oi_30.groupby("product_id").size().rename("units30")
    sold_90 = oi_90.groupby("product_id").size().rename("units90")
    sold_all = oi_valid.groupby("product_id").size().rename("unitsAll")

    # Global KPIs
    total_avail = int(len(avail))
    total_cost = round(float(avail["cost"].sum()), 2)
    total_retail = round(float(avail["retail_price"].sum()), 2)
    avg_age = round(float(avail["age_days"].mean()), 1)
    median_age = round(float(avail["age_days"].median()), 1)
    aging_90 = int((avail["age_bucket"] == "90+").sum())
    stocked_products = int(avail["product_id"].nunique())
    total_catalog_products = int(prod["product_id"].nunique())
    dc_count = int(avail["product_distribution_center_id"].nunique())

    # Multi-dimensional cube for 100% accurate live filtering in browser
    cube_df = (
        avail.groupby(["product_distribution_center_id", "department", "category", "age_bucket"], as_index=False)
        .agg(
            units=("inventory_item_id", "count"),
            costValue=("cost", "sum"),
            ageSum=("age_days", "sum"),
            products=("product_id", "nunique"),
        )
    )
    cube = [
        {
            "dc": int(r["product_distribution_center_id"]),
            "dept": str(r["department"]),
            "cat": str(r["category"]),
            "age": str(r["age_bucket"]),
            "units": int(r["units"]),
            "cost": round(float(r["costValue"]), 2),
            "ageSum": round(float(r["ageSum"]), 1),
            "prods": int(r["products"]),
        }
        for _, r in cube_df.iterrows()
    ]

    # Distribution center summary (sorted by available units desc)
    dc_agg = (
        avail.groupby(["product_distribution_center_id", "center_name"], as_index=False)
        .agg(
            units=("inventory_item_id", "count"),
            costValue=("cost", "sum"),
            avgAge=("age_days", "mean"),
            products=("product_id", "nunique"),
        )
        .sort_values("units", ascending=False)
    )
    dc_90 = avail[avail["age_bucket"] == "90+"].groupby("product_distribution_center_id").size().to_dict()
    centers = []
    for _, r in dc_agg.iterrows():
        cid = int(r["product_distribution_center_id"])
        cname = str(r["center_name"])
        top_cats = (
            avail[avail["product_distribution_center_id"] == cid]
            .groupby("category")
            .size()
            .sort_values(ascending=False)
            .head(3)
        )
        top_prods = (
            avail[avail["product_distribution_center_id"] == cid]
            .groupby(["product_id", "name_for_analysis", "category"], as_index=False)
            .agg(units=("inventory_item_id", "count"), cost=("cost", "sum"))
            .sort_values("cost", ascending=False)
            .head(3)
        )
        centers.append({
            "id": cid,
            "name": cname,
            "shortName": short_center_name(cname),
            "units": int(r["units"]),
            "costValue": round(float(r["costValue"]), 2),
            "avgAge": round(float(r["avgAge"]), 1),
            "aging90": int(dc_90.get(cid, 0)),
            "products": int(r["products"]),
            "sharePct": round(100.0 * float(r["units"]) / total_avail, 2),
            "topCategories": [{"category": str(k), "units": int(v)} for k, v in top_cats.items()],
            "topProducts": [
                {
                    "id": int(p["product_id"]),
                    "name": str(p["name_for_analysis"]),
                    "category": str(p["category"]),
                    "units": int(p["units"]),
                    "costValue": round(float(p["cost"]), 2),
                }
                for _, p in top_prods.iterrows()
            ],
        })

    # Per-product inventory & demand summary
    p_agg = (
        avail.groupby(["product_id", "name_for_analysis", "brand_for_analysis", "category", "department"], as_index=False)
        .agg(
            availableUnits=("inventory_item_id", "count"),
            costValue=("cost", "sum"),
            unitCost=("cost", "mean"),
            avgAge=("age_days", "mean"),
            dcId=("product_distribution_center_id", "first"),
            dcName=("center_name", "first"),
        )
    )
    p_age = avail.pivot_table(
        index="product_id",
        columns="age_bucket",
        values="inventory_item_id",
        aggfunc="count",
        fill_value=0,
    )
    for b in AGE_BUCKETS:
        if b not in p_age.columns:
            p_age[b] = 0
    p_agg = p_agg.merge(p_age[AGE_BUCKETS].reset_index(), on="product_id", how="left")
    p_agg = p_agg.merge(sold_30.reset_index(), on="product_id", how="left")
    p_agg = p_agg.merge(sold_90.reset_index(), on="product_id", how="left")
    p_agg = p_agg.merge(sold_all.reset_index(), on="product_id", how="left")
    for col in ["units30", "units90", "unitsAll"]:
        p_agg[col] = p_agg[col].fillna(0).astype(int)

    p_agg["velocity30"] = p_agg["units30"] / 30.0
    p_agg["velocity90"] = p_agg["units90"] / 90.0
    p_agg["coverage90"] = np.where(
        p_agg["velocity90"] > 0, p_agg["availableUnits"] / p_agg["velocity90"], np.nan
    )
    p_agg["coverage30"] = np.where(
        p_agg["velocity30"] > 0, p_agg["availableUnits"] / p_agg["velocity30"], np.nan
    )

    # Demand summary across ALL stocked products (for honest global stats)
    zero_sales_90 = int((p_agg["units90"] == 0).sum())
    has_sales_90 = int((p_agg["units90"] > 0).sum())
    low_cov_30 = int(((p_agg["units90"] > 0) & (p_agg["coverage90"] <= 90)).sum())
    high_cov_365 = int(((p_agg["units90"] > 0) & (p_agg["coverage90"] > 365)).sum())
    total_units_30 = int(oi_30.shape[0])
    total_units_90 = int(oi_90.shape[0])

    # Keep a curated 160-product table union: top cost, top units, top 90+ aging, top 90d demand
    top_ids = set(p_agg.nlargest(60, "costValue")["product_id"])
    top_ids |= set(p_agg.nlargest(50, "availableUnits")["product_id"])
    top_ids |= set(p_agg.nlargest(40, "90+")["product_id"])
    top_ids |= set(p_agg.nlargest(40, "units90")["product_id"])
    sub = p_agg[p_agg["product_id"].isin(top_ids)].sort_values("costValue", ascending=False).head(160)

    products = [
        {
            "id": int(r["product_id"]),
            "name": str(r["name_for_analysis"]),
            "brand": str(r["brand_for_analysis"]),
            "category": str(r["category"]),
            "department": str(r["department"]),
            "dcId": int(r["dcId"]),
            "dcName": str(r["dcName"]),
            "availableUnits": int(r["availableUnits"]),
            "unitCost": round(float(r["unitCost"]), 2),
            "costValue": round(float(r["costValue"]), 2),
            "avgAge": round(float(r["avgAge"]), 1),
            "aging": {
                "0-30": int(r["0-30"]),
                "31-60": int(r["31-60"]),
                "61-90": int(r["61-90"]),
                "90+": int(r["90+"]),
            },
            "units30": int(r["units30"]),
            "units90": int(r["units90"]),
            "unitsAll": int(r["unitsAll"]),
            "velocity30": round(float(r["velocity30"]), 3),
            "velocity90": round(float(r["velocity90"]), 3),
            "coverage30": None if pd.isna(r["coverage30"]) else round(float(r["coverage30"]), 1),
            "coverage90": None if pd.isna(r["coverage90"]) else round(float(r["coverage90"]), 1),
        }
        for _, r in sub.iterrows()
    ]

    # Category-level demand vs stock summary (all 26 categories)
    cat_avail = (
        avail.groupby("category", as_index=False)
        .agg(
            units=("inventory_item_id", "count"),
            costValue=("cost", "sum"),
            avgAge=("age_days", "mean"),
            aging90=("age_bucket", lambda s: int((s == "90+").sum())),
        )
    )
    oi_90_cat = oi_90.merge(prod[["product_id", "category"]], on="product_id", how="left")
    cat_sold_90 = oi_90_cat.groupby("category").size().rename("sold90")
    cat_avail = cat_avail.merge(cat_sold_90.reset_index(), on="category", how="left")
    cat_avail["sold90"] = cat_avail["sold90"].fillna(0).astype(int)
    cat_demand = [
        {
            "category": str(r["category"]),
            "units": int(r["units"]),
            "costValue": round(float(r["costValue"]), 2),
            "avgAge": round(float(r["avgAge"]), 1),
            "aging90": int(r["aging90"]),
            "sold90": int(r["sold90"]),
            "coverageDays90": round(float(r["units"]) / (float(r["sold90"]) / 90.0), 1) if r["sold90"] > 0 else None,
        }
        for _, r in cat_avail.sort_values("units", ascending=False).iterrows()
    ]

    # Data-driven insights (calculated directly from source tables)
    top_cat = cat_demand[0]
    oldest_cat = max(cat_demand, key=lambda x: x["aging90"])
    top_dc = centers[0]
    top_cost_prod = products[0]
    insights = [
        {
            "id": "top-cat",
            "title": "Largest Stock Category",
            "value": f"{top_cat['category']} ({top_cat['units']:,} units)",
            "detail": f"Holds {100.0 * top_cat['units'] / total_avail:.1f}% of all available inventory units, with an estimated cost value of ${top_cat['costValue']:,.2f}.",
            "tone": "blue",
        },
        {
            "id": "top-dc",
            "title": "Largest Distribution Center",
            "value": f"{top_dc['name']} ({top_dc['units']:,} units)",
            "detail": f"Stores {top_dc['sharePct']:.1f}% of available units (${top_dc['costValue']:,.2f} cost value) across {top_dc['products']:,} products.",
            "tone": "cyan",
        },
        {
            "id": "top-cost",
            "title": "Highest Cost-Value Product",
            "value": f"${top_cost_prod['costValue']:,.2f}",
            "detail": f"{top_cost_prod['name']} ({top_cost_prod['availableUnits']:,} available units at ~${top_cost_prod['unitCost']:,.2f} unit cost).",
            "tone": "violet",
        },
        {
            "id": "oldest-cat",
            "title": "Most Aged Stock (90+ days)",
            "value": f"{oldest_cat['category']} ({oldest_cat['aging90']:,} units)",
            "detail": f"Has the highest count of unsold units older than 90 days as of 2026-12-18 (avg age {oldest_cat['avgAge']:.0f} days).",
            "tone": "amber",
        },
        {
            "id": "zero-demand",
            "title": "No Recent 90-Day Sales",
            "value": f"{zero_sales_90:,} products",
            "detail": f"{100.0 * zero_sales_90 / stocked_products:.1f}% of stocked products had zero qualifying orders between 2026-09-20 and 2026-12-18.",
            "tone": "coral",
        },
        {
            "id": "active-demand",
            "title": "Recent Qualifying Demand (90d)",
            "value": f"{total_units_90:,} units sold",
            "detail": f"{total_units_30:,} units sold in the last 30 days across qualifying orders (Complete, Shipped, Processing). {low_cov_30:,} stocked products show <= 90 days of coverage.",
            "tone": "teal",
        },
    ]

    payload = {
        "meta": {
            "asOfDate": "2026-12-18",
            "demandWindow30": "2026-11-19 to 2026-12-18",
            "demandWindow90": "2026-09-20 to 2026-12-18",
            "totalInventoryRecords": int(len(inv)),
            "soldInventoryRecords": sold_count,
            "duplicateIds": dup_inv,
            "missingProductLinks": missing_prod,
            "missingCenterLinks": missing_dc,
            "futureCreatedExcluded": future_created,
            "qualifyingStatuses": sorted(QUALIFYING_STATUSES),
            "datasetNote": "Synthetic public BigQuery dataset (thelook_ecommerce) — not real-time warehouse stock.",
        },
        "kpis": {
            "availableUnits": total_avail,
            "stockedProducts": stocked_products,
            "totalCatalogProducts": total_catalog_products,
            "costValue": total_cost,
            "retailValue": total_retail,
            "avgAgeDays": avg_age,
            "medianAgeDays": median_age,
            "aging90Units": aging_90,
            "aging90Pct": round(100.0 * aging_90 / total_avail, 2),
            "distributionCenters": dc_count,
            "sold30Units": total_units_30,
            "sold90Units": total_units_90,
            "productsWithSales90": has_sales_90,
            "productsZeroSales90": zero_sales_90,
            "lowCoverageProducts90": low_cov_30,
            "highCoverageProducts365": high_cov_365,
        },
        "departments": sorted(avail["department"].dropna().unique().tolist()),
        "categories": sorted(avail["category"].dropna().unique().tolist()),
        "ageBuckets": AGE_BUCKETS,
        "cube": cube,
        "centers": centers,
        "categoryDemand": cat_demand,
        "products": products,
        "insights": insights,
    }

    OUT.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")
    size_kb = OUT.stat().st_size / 1024.0
    print(f"wrote {OUT.name}: {size_kb:.1f} KB")
    print(f"  avail={total_avail:,} | cost=${total_cost:,.2f} | stocked={stocked_products:,}/{total_catalog_products:,}")
    print(f"  avgAge={avg_age}d | medianAge={median_age}d | 90+={aging_90:,} ({100*aging_90/total_avail:.1f}%)")
    print(f"  dc={dc_count} | sold30={total_units_30:,} | sold90={total_units_90:,} | zeroSales90={zero_sales_90:,}")
    print(f"  cubeRows={len(cube)} | topProducts={len(products)} | cats={len(cat_demand)}")
    print(f"  integrity: dupes={dup_inv}, missingProd={missing_prod}, missingDC={missing_dc}")


if __name__ == "__main__":
    main()
