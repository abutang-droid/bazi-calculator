/**
 * PaywallCard — OraSage 计费方案卡片组件
 *
 * 纵向展示 basic / advanced / premium 三个方案，点击调用 onPay() 回调。
 * 墨金配色，纯 UI，不含任何业务逻辑。
 *
 * Props:
 *   onPay(planType)  — 点击方案按钮时触发
 *   className       — 可选外部 class
 */

import type { PlanType } from "@shared/types";
import { useT } from "@/lib/i18n";

// ─── 墨金设计令牌 ───
const GOLD      = "#C4A04E";
const GOLD_LIT  = "#D4B86A";
const HEADING   = "#EDE8D8";
const MUTED     = "#6E6858";
const BG_CARD   = "#15122A";
const BORDER    = "rgba(196,160,78,0.18)";
const SANS      = "'Noto Sans SC', 'PingFang SC', sans-serif";
const SERIF     = "'Noto Serif SC', serif";

const PLANS: { type: PlanType; price: string; highlight?: boolean }[] = [
  { type: "basic",    price: "¥69" },
  { type: "advanced", price: "¥699",  highlight: true },
  { type: "premium",  price: "¥1999" },
];

interface PaywallCardProps {
  onPay: (planType: PlanType) => void;
  className?: string;
}

export function PaywallCard({ onPay, className }: PaywallCardProps) {
  const { t } = useT();

  return (
    <div
      className={className}
      style={{
        borderRadius: 12,
        padding: "1.25rem 1.25rem 1rem",
        background: "linear-gradient(180deg, rgba(196,160,78,0.04) 0%, rgba(10,8,21,0.5) 100%)",
        border: "1px solid rgba(196,160,78,0.12)",
      }}
    >
      <p style={{ color: MUTED, fontSize: "0.75rem", textAlign: "center", marginBottom: "0.75rem" }}>
        {t('paywall.subtitle')}
      </p>

      <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
        {PLANS.map((plan) => (
          <button
            key={plan.type}
            type="button"
            onClick={() => onPay(plan.type)}
            style={{
              width: "100%",
              borderRadius: 12,
              padding: "0.75rem 1rem",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              background: plan.highlight ? "#0F0C20" : BG_CARD,
              border: plan.highlight ? `1px solid ${GOLD}` : `1px solid ${BORDER}`,
              transition: "all 0.15s ease",
              cursor: "pointer",
              outline: "none",
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.transform = "translateY(-1px)";
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.transform = "translateY(0)";
            }}
          >
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <span
                  style={{
                    color: plan.highlight ? GOLD_LIT : HEADING,
                    fontFamily: SANS,
                    fontSize: "0.875rem",
                    fontWeight: 700,
                  }}
                >
                  {t(`plan.${plan.type}.name`)}
                </span>
                {plan.highlight && (
                  <span
                    style={{
                      background: GOLD,
                      color: "#0A0815",
                      fontFamily: SANS,
                      fontSize: "0.625rem",
                      fontWeight: 600,
                      padding: "0.125rem 0.5rem",
                      borderRadius: 999,
                    }}
                  >
                    {t('plan.popular')}
                  </span>
                )}
              </div>
              <p style={{ color: plan.highlight ? "rgba(255,255,255,0.5)" : MUTED, fontSize: "0.75rem", marginTop: "0.25rem" }}>
                {t(`plan.${plan.type}.desc`)}
              </p>
            </div>
            <span style={{ color: GOLD, fontFamily: SERIF, fontSize: "1rem", fontWeight: 700 }}>
              {plan.price}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
