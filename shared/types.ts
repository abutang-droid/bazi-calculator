/**
 * Unified type exports
 * Import shared types from this single entry point.
 */

export type * from "../drizzle/schema";
export * from "./_core/errors";

// ─── 付费方案类型 ─────────────────────────────────────────────────────────────

export type PlanType = "report" | "standard" | "premium";

export interface PlanOption {
  type: PlanType;
  name: string;
  nameEn: string;
  price: string;
  priceLabel: string;
  description: string;
  features: string[];
  disableFeatures?: string[];
  buttonLabel: string;
  popular?: boolean;
}

export const PLAN_OPTIONS: PlanOption[] = [
  {
    type: "report",
    name: "数字报告",
    nameEn: "Digital Report",
    price: "9.9",
    priceLabel: "$9.9",
    description: "完整AI解读报告，PDF下载",
    features: [ "AI深度解读报告（7章节）", "PDF下载" ],
    disableFeatures: ["五行手串", "能量激活指南", "礼盒包装"],
    buttonLabel: "立即购买",
  },
  {
    type: "standard",
    name: "标准套装",
    nameEn: "Standard Set",
    price: "99",
    priceLabel: "$99",
    description: "数字报告 + 五行手串（标准版）",
    features: [
      "AI深度解读报告（7章节）", "PDF下载",
      "五行手串（标准版）", "能量激活指南",
    ],
    buttonLabel: "立即购买",
    popular: true,
  },
  {
    type: "premium",
    name: "礼盒套装",
    nameEn: "Premium Set",
    price: "299",
    priceLabel: "$299",
    description: "数字报告 + 五行手串（礼盒版）+ 配件",
    features: [
      "AI深度解读报告（7章节）", "PDF下载",
      "五行手串（礼盒版）", "能量激活指南",
      "配件（石印章、檀香等）", "红木礼盒",
    ],
    buttonLabel: "立即购买",
  },
];

// ─── 手串推荐类型 ─────────────────────────────────────────────────────────────

export interface BraceletData {
  wuXing: string;
  material: string;
  spec: string;
  effect: string;
  description: string;
  scene: string;
  energyGuide: string;
}

export interface BraceletRecommendation {
  bracelet: BraceletData;
  reason: string;
  deficiencyWx: string;
  deficiencyCount: number;
}
