/*
 * 八字排盘结果组件
 * 墨金风格：命盘表格 + 五行柱状图 + 大运流年
 */

import { BaziResult, WU_XING_COLOR, WU_XING_BG, DI_ZHI_CANG_GAN } from "@/lib/bazi";

interface Props {
  result: BaziResult;
  onBack: () => void;
}

const PILLAR_LABELS = ["年柱", "月柱", "日柱", "时柱"];

function GanZhiCell({ gan, zhi, label, isDay, shiShen }: {
  gan: string; zhi: string; label: string; isDay?: boolean; shiShen: Record<string, string>;
}) {
  const cangGan = DI_ZHI_CANG_GAN[zhi] ?? [];
  return (
    <div className={`flex flex-col items-center gap-1 flex-1 ${isDay ? "relative" : ""}`}>
      {isDay && (
        <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 text-[9px] px-1.5 py-0.5 rounded-full"
          style={{ background: "rgba(200,168,75,0.25)", color: "#f0d080", border: "1px solid rgba(200,168,75,0.4)", whiteSpace: "nowrap" }}>
          日主
        </span>
      )}
      {/* 十神 */}
      <span className="text-[10px] h-4" style={{ color: "rgba(200,168,75,0.5)" }}>
        {isDay ? "—" : (shiShen[gan] ?? "")}
      </span>
      {/* 天干 */}
      <div className={`w-10 h-10 rounded flex items-center justify-center text-lg font-bold ${isDay ? "ring-1 ring-yellow-400/50" : ""}`}
        style={{ background: isDay ? "rgba(200,168,75,0.2)" : "rgba(255,255,255,0.05)", color: "#f0d080", fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif" }}>
        {gan}
      </div>
      {/* 地支 */}
      <div className="w-10 h-10 rounded flex items-center justify-center text-lg font-bold"
        style={{ background: "rgba(255,255,255,0.04)", color: "#c8a84b", fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif" }}>
        {zhi}
      </div>
      {/* 藏干 */}
      <div className="flex gap-0.5">
        {cangGan.map((cg, i) => (
          <span key={i} className="text-[9px] px-1 py-0.5 rounded"
            style={{ background: "rgba(200,168,75,0.1)", color: "rgba(200,168,75,0.6)" }}>
            {cg}
          </span>
        ))}
      </div>
      {/* 柱标签 */}
      <span className="text-[10px] mt-0.5" style={{ color: "rgba(200,168,75,0.4)" }}>{label}</span>
    </div>
  );
}

function WuXingBar({ label, value, max }: { label: string; value: number; max: number }) {
  const pct = max > 0 ? (value / max) * 100 : 0;
  const color = WU_XING_COLOR[label];
  const bg = WU_XING_BG[label];
  return (
    <div className="flex items-center gap-2">
      <span className="w-4 text-xs font-bold shrink-0" style={{ color }}>{label}</span>
      <div className="flex-1 h-2.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${pct}%`, background: color, boxShadow: `0 0 6px ${color}40` }}
        />
      </div>
      <span className="w-6 text-xs text-right shrink-0" style={{ color: "rgba(200,168,75,0.6)" }}>
        {value % 1 === 0 ? value : value.toFixed(1)}
      </span>
    </div>
  );
}

export default function BaziResultView({ result, onBack }: Props) {
  const pillars = [result.year, result.month, result.day, result.hour];
  const wxEntries = Object.entries(result.wuXing) as [string, number][];
  const maxWx = Math.max(...wxEntries.map(([, v]) => v), 1);
  const totalWx = wxEntries.reduce((s, [, v]) => s + v, 0);

  return (
    <div className="flex flex-col gap-4 animate-fade-in-up">

      {/* ── 返回按钮 ── */}
      <button
        type="button"
        onClick={onBack}
        className="flex items-center gap-1.5 text-sm transition-opacity hover:opacity-80 active:scale-95"
        style={{ color: "rgba(200,168,75,0.7)" }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 18 9 12 15 6"/>
        </svg>
        重新排盘
      </button>

      {/* ── 个人信息 ── */}
      <div className="rounded-xl px-5 py-4" style={{ background: "rgba(0,0,0,0.35)", border: "1px solid rgba(200,168,75,0.3)", backdropFilter: "blur(4px)" }}>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-gold-gradient" style={{ fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif" }}>
              {result.name}
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "rgba(200,168,75,0.5)" }}>
              {result.gender === "male" ? "男命" : "女命"} · {result.birthStr}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs" style={{ color: "rgba(200,168,75,0.4)" }}>日主</p>
            <p className="text-2xl font-black text-gold-gradient" style={{ fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif" }}>
              {result.riZhu}
            </p>
          </div>
        </div>
      </div>

      {/* ── 八字命盘 ── */}
      <div className="rounded-xl px-4 py-4" style={{ background: "rgba(0,0,0,0.3)", border: "1px solid rgba(200,168,75,0.25)", backdropFilter: "blur(4px)" }}>
        <h3 className="label-gold text-sm mb-4 flex items-center gap-2">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/>
          </svg>
          八字命盘
        </h3>
        <div className="flex gap-2 justify-around pt-3">
          {pillars.map((p, i) => (
            <GanZhiCell
              key={i}
              gan={p.gan}
              zhi={p.zhi}
              label={PILLAR_LABELS[i]}
              isDay={i === 2}
              shiShen={result.shiShen}
            />
          ))}
        </div>
      </div>

      {/* ── 五行分析 ── */}
      <div className="rounded-xl px-5 py-4" style={{ background: "rgba(0,0,0,0.3)", border: "1px solid rgba(200,168,75,0.25)", backdropFilter: "blur(4px)" }}>
        <h3 className="label-gold text-sm mb-4 flex items-center gap-2">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
          </svg>
          五行分析
        </h3>
        <div className="flex flex-col gap-2.5">
          {wxEntries.map(([label, value]) => (
            <WuXingBar key={label} label={label} value={value} max={totalWx} />
          ))}
        </div>
        {/* 五行标签云 */}
        <div className="flex flex-wrap gap-1.5 mt-3 pt-3" style={{ borderTop: "1px solid rgba(200,168,75,0.1)" }}>
          {wxEntries.sort((a, b) => b[1] - a[1]).map(([label, value]) => (
            <span key={label} className="text-xs px-2 py-1 rounded-full"
              style={{ background: WU_XING_BG[label], color: WU_XING_COLOR[label], border: `1px solid ${WU_XING_COLOR[label]}30` }}>
              {label} {value % 1 === 0 ? value : value.toFixed(1)}
            </span>
          ))}
        </div>
      </div>

      {/* ── 大运 ── */}
      <div className="rounded-xl px-5 py-4" style={{ background: "rgba(0,0,0,0.3)", border: "1px solid rgba(200,168,75,0.25)", backdropFilter: "blur(4px)" }}>
        <h3 className="label-gold text-sm mb-4 flex items-center gap-2">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
          </svg>
          大运排列
        </h3>
        <div className="grid grid-cols-4 gap-2">
          {result.daYun.map((dy, i) => (
            <div key={i} className="flex flex-col items-center gap-1 rounded-lg py-2.5"
              style={{ background: i === 0 ? "rgba(200,168,75,0.12)" : "rgba(255,255,255,0.03)", border: `1px solid ${i === 0 ? "rgba(200,168,75,0.4)" : "rgba(200,168,75,0.12)"}` }}>
              <span className="text-[10px]" style={{ color: "rgba(200,168,75,0.5)" }}>{dy.label}</span>
              <span className="text-base font-bold" style={{ color: "#f0d080", fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif" }}>{dy.gan}</span>
              <span className="text-base font-bold" style={{ color: "#c8a84b", fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif" }}>{dy.zhi}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ── 命理小结 ── */}
      <div className="rounded-xl px-5 py-4" style={{ background: "rgba(0,0,0,0.3)", border: "1px solid rgba(200,168,75,0.25)", backdropFilter: "blur(4px)" }}>
        <h3 className="label-gold text-sm mb-3 flex items-center gap-2">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>
          </svg>
          命理小结
        </h3>
        <div className="text-xs leading-relaxed space-y-2" style={{ color: "rgba(200,168,75,0.6)" }}>
          <p>
            命主 <span style={{ color: "#f0d080" }}>{result.name}</span>，
            日主为 <span style={{ color: "#f0d080" }}>{result.riZhu}</span> 干，
            {result.wuXing["木"] + result.wuXing["火"] > result.wuXing["金"] + result.wuXing["水"]
              ? "命局木火旺盛，性情积极进取，宜从事创造性工作。"
              : result.wuXing["金"] + result.wuXing["水"] > result.wuXing["木"] + result.wuXing["火"]
              ? "命局金水充盈，思维敏锐，处事冷静，宜从事分析研究类工作。"
              : "命局五行较为均衡，性情平和，适应能力强。"}
          </p>
          <p>
            {Object.entries(result.wuXing).sort((a, b) => b[1] - a[1])[0][0]}行最旺，
            {Object.entries(result.wuXing).sort((a, b) => a[1] - b[1])[0][0]}行最弱，
            宜补{Object.entries(result.wuXing).sort((a, b) => a[1] - b[1])[0][0]}以调候。
          </p>
          <p className="text-[10px] pt-1" style={{ color: "rgba(200,168,75,0.3)" }}>
            ※ 以上分析仅供参考，命理之道博大精深，如需深度解读请咨询专业命理师。
          </p>
        </div>
      </div>

      {/* 底部间距 */}
      <div className="h-4" />
    </div>
  );
}
