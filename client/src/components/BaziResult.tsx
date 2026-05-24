/*
 * 八字排盘结果组件 v2
 * 墨金风格：命盘表格 + 五行柱状图 + 身强弱 + 喜忌神 + 神煞 + 大运 + 双人合盘
 */

import {
  SingleBaziResult, DoubleBaziResult,
  WU_XING_COLOR, WU_XING_BG, DI_ZHI_CANG_GAN,
} from "@/lib/bazi";

// ── 类型 ──────────────────────────────────────────────────────────────────────
interface SingleProps {
  result: SingleBaziResult;
  onBack: () => void;
}
interface DoubleProps {
  result: DoubleBaziResult;
  onBack: () => void;
}

// ── 常量 ──────────────────────────────────────────────────────────────────────
const PILLAR_LABELS = ["年柱", "月柱", "日柱", "时柱"];

const GOLD = "#f0d080";
const GOLD_DIM = "rgba(200,168,75,0.6)";
const GOLD_FAINT = "rgba(200,168,75,0.25)";
const CARD_BG = "rgba(0,0,0,0.35)";
const CARD_BORDER = "rgba(200,168,75,0.28)";

// ── 子组件 ────────────────────────────────────────────────────────────────────

function SectionCard({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="rounded-xl px-4 py-4" style={{ background: CARD_BG, border: `1px solid ${CARD_BORDER}`, backdropFilter: "blur(4px)" }}>
      <h3 className="text-sm mb-3 flex items-center gap-2" style={{ color: GOLD_DIM }}>
        {icon}
        {title}
      </h3>
      {children}
    </div>
  );
}

function GanZhiCell({ gan, zhi, label, isDay, shiShen }: {
  gan: string; zhi: string; label: string; isDay?: boolean; shiShen: Record<string, string>;
}) {
  const cangGan = DI_ZHI_CANG_GAN[zhi] ?? [];
  return (
    <div className={`flex flex-col items-center gap-1 flex-1 ${isDay ? "relative" : ""}`}>
      {isDay && (
        <span className="absolute -top-3 left-1/2 -translate-x-1/2 text-[9px] px-1.5 py-0.5 rounded-full whitespace-nowrap"
          style={{ background: "rgba(200,168,75,0.2)", color: GOLD, border: `1px solid ${GOLD_FAINT}` }}>
          日主
        </span>
      )}
      <span className="text-[10px] h-4" style={{ color: "rgba(200,168,75,0.45)" }}>
        {isDay ? "—" : (shiShen[gan] ?? "")}
      </span>
      <div className={`w-10 h-10 rounded flex items-center justify-center text-lg font-bold ${isDay ? "ring-1 ring-yellow-400/50" : ""}`}
        style={{ background: isDay ? "rgba(200,168,75,0.18)" : "rgba(255,255,255,0.05)", color: GOLD, fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif" }}>
        {gan}
      </div>
      <div className="w-10 h-10 rounded flex items-center justify-center text-lg font-bold"
        style={{ background: "rgba(255,255,255,0.04)", color: "#c8a84b", fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif" }}>
        {zhi}
      </div>
      <div className="flex gap-0.5 flex-wrap justify-center">
        {cangGan.map((cg, i) => (
          <span key={i} className="text-[9px] px-1 py-0.5 rounded"
            style={{ background: "rgba(200,168,75,0.08)", color: "rgba(200,168,75,0.55)" }}>
            {cg}
          </span>
        ))}
      </div>
      <span className="text-[10px] mt-0.5" style={{ color: "rgba(200,168,75,0.35)" }}>{label}</span>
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
      <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
        <div className="h-full rounded-full transition-all duration-700"
          style={{ width: `${pct}%`, background: color, boxShadow: `0 0 5px ${color}40` }} />
      </div>
      <span className="w-8 text-xs text-right shrink-0" style={{ color: GOLD_DIM }}>
        {value % 1 === 0 ? value : value.toFixed(1)}
      </span>
    </div>
  );
}

// 单人结果主体（可复用于双人合盘中）
function SingleResultBody({ result, compact }: { result: SingleBaziResult; compact?: boolean }) {
  const pillars = [result.year, result.month, result.day, result.hour];
  const wxEntries = Object.entries(result.wuXing) as [string, number][];
  const maxWx = Math.max(...wxEntries.map(([, v]) => v), 1);
  const totalWx = wxEntries.reduce((s, [, v]) => s + v, 0);
  const shenshaCnt = Object.keys(result.shensha).length;

  return (
    <div className="flex flex-col gap-3">
      {/* 身份信息 */}
      {!compact && (
        <div className="rounded-xl px-5 py-3.5" style={{ background: CARD_BG, border: `1px solid ${CARD_BORDER}`, backdropFilter: "blur(4px)" }}>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold" style={{ color: GOLD, fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif" }}>
                {result.name}
              </h2>
              <p className="text-xs mt-0.5" style={{ color: "rgba(200,168,75,0.5)" }}>
                {result.gender === "male" ? "男命" : "女命"} · {result.birthStr}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs" style={{ color: "rgba(200,168,75,0.4)" }}>日主</p>
              <p className="text-2xl font-black" style={{ color: GOLD, fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif" }}>
                {result.riZhu}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 八字命盘 */}
      <SectionCard title="八字命盘" icon={
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/>
        </svg>
      }>
        <div className="flex gap-2 justify-around pt-3">
          {pillars.map((p, i) => (
            <GanZhiCell key={i} gan={p.gan} zhi={p.zhi} label={PILLAR_LABELS[i]} isDay={i === 2} shiShen={result.shiShen} />
          ))}
        </div>
      </SectionCard>

      {/* 身强弱 + 喜忌神 */}
      <SectionCard title="命局分析" icon={
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
        </svg>
      }>
        <div className="grid grid-cols-3 gap-2">
          <div className="flex flex-col items-center gap-1 rounded-lg py-2.5"
            style={{ background: "rgba(200,168,75,0.08)", border: `1px solid ${GOLD_FAINT}` }}>
            <span className="text-[10px]" style={{ color: "rgba(200,168,75,0.45)" }}>日主</span>
            <span className="text-lg font-bold" style={{ color: GOLD, fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif" }}>{result.riZhu}</span>
          </div>
          <div className="flex flex-col items-center gap-1 rounded-lg py-2.5"
            style={{ background: "rgba(200,168,75,0.08)", border: `1px solid ${GOLD_FAINT}` }}>
            <span className="text-[10px]" style={{ color: "rgba(200,168,75,0.45)" }}>强弱</span>
            <span className="text-base font-bold" style={{ color: result.strength === '身强' ? '#4ade80' : result.strength === '身弱' ? '#f87171' : GOLD }}>
              {result.strength}
            </span>
          </div>
          <div className="flex flex-col items-center gap-1 rounded-lg py-2.5"
            style={{ background: "rgba(200,168,75,0.08)", border: `1px solid ${GOLD_FAINT}` }}>
            <span className="text-[10px]" style={{ color: "rgba(200,168,75,0.45)" }}>神煞</span>
            <span className="text-base font-bold" style={{ color: GOLD }}>{shenshaCnt > 0 ? `${shenshaCnt}项` : '无'}</span>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-lg px-3 py-2" style={{ background: "rgba(74,222,128,0.06)", border: "1px solid rgba(74,222,128,0.2)" }}>
            <p className="text-[10px] mb-1" style={{ color: "rgba(74,222,128,0.6)" }}>喜用神</p>
            <p className="text-sm font-bold" style={{ color: "#4ade80" }}>
              {result.favorable.length > 0 ? result.favorable.join(' / ') : '均衡'}
            </p>
          </div>
          <div className="rounded-lg px-3 py-2" style={{ background: "rgba(248,113,113,0.06)", border: "1px solid rgba(248,113,113,0.2)" }}>
            <p className="text-[10px] mb-1" style={{ color: "rgba(248,113,113,0.6)" }}>忌神</p>
            <p className="text-sm font-bold" style={{ color: "#f87171" }}>
              {result.unfavorable.length > 0 ? result.unfavorable.join(' / ') : '均衡'}
            </p>
          </div>
        </div>
      </SectionCard>

      {/* 五行分析 */}
      <SectionCard title="五行分析" icon={
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
        </svg>
      }>
        <div className="flex flex-col gap-2">
          {wxEntries.map(([label, value]) => (
            <WuXingBar key={label} label={label} value={value} max={totalWx} />
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5 mt-3 pt-3" style={{ borderTop: "1px solid rgba(200,168,75,0.1)" }}>
          {wxEntries.sort((a, b) => b[1] - a[1]).map(([label, value]) => (
            <span key={label} className="text-xs px-2 py-1 rounded-full"
              style={{ background: WU_XING_BG[label], color: WU_XING_COLOR[label], border: `1px solid ${WU_XING_COLOR[label]}30` }}>
              {label} {value % 1 === 0 ? value : value.toFixed(1)}
            </span>
          ))}
        </div>
      </SectionCard>

      {/* 神煞 */}
      {shenshaCnt > 0 && (
        <SectionCard title="神煞" icon={
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
          </svg>
        }>
          <div className="flex flex-wrap gap-2">
            {Object.entries(result.shensha).map(([name, vals]) => (
              <div key={name} className="rounded-lg px-3 py-2" style={{ background: "rgba(200,168,75,0.08)", border: `1px solid ${GOLD_FAINT}` }}>
                <p className="text-[10px]" style={{ color: GOLD_DIM }}>{name}</p>
                <p className="text-sm font-bold" style={{ color: GOLD, fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif" }}>
                  {vals.join(' ')}
                </p>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {/* 大运 */}
      <SectionCard title="大运排列" icon={
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
        </svg>
      }>
        <div className="grid grid-cols-4 gap-2">
          {result.daYun.map((dy, i) => (
            <div key={i} className="flex flex-col items-center gap-1 rounded-lg py-2.5"
              style={{ background: i === 0 ? "rgba(200,168,75,0.12)" : "rgba(255,255,255,0.03)", border: `1px solid ${i === 0 ? "rgba(200,168,75,0.4)" : "rgba(200,168,75,0.12)"}` }}>
              <span className="text-[10px]" style={{ color: "rgba(200,168,75,0.5)" }}>{dy.label}</span>
              <span className="text-base font-bold" style={{ color: GOLD, fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif" }}>{dy.gan}</span>
              <span className="text-base font-bold" style={{ color: "#c8a84b", fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif" }}>{dy.zhi}</span>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* 命理小结 */}
      <SectionCard title="命理小结" icon={
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
        </svg>
      }>
        <div className="text-xs leading-relaxed space-y-2" style={{ color: GOLD_DIM }}>
          <p>
            命主 <span style={{ color: GOLD }}>{result.name}</span>，
            日主 <span style={{ color: GOLD }}>{result.riZhu}</span> 干，
            命局 <span style={{ color: result.strength === '身强' ? '#4ade80' : result.strength === '身弱' ? '#f87171' : GOLD }}>{result.strength}</span>，
            {result.favorable.length > 0 && <>喜用 <span style={{ color: '#4ade80' }}>{result.favorable.join('、')}</span>，</>}
            {result.unfavorable.length > 0 && <>忌 <span style={{ color: '#f87171' }}>{result.unfavorable.join('、')}</span>。</>}
          </p>
          <p>
            {wxEntries.sort((a, b) => b[1] - a[1])[0][0]}行最旺，
            {wxEntries.sort((a, b) => a[1] - b[1])[0][0]}行最弱，
            宜补{wxEntries.sort((a, b) => a[1] - b[1])[0][0]}以调候。
          </p>
          <p className="text-[10px] pt-1" style={{ color: "rgba(200,168,75,0.3)" }}>
            ※ 以上分析仅供参考，命理之道博大精深，如需深度解读请咨询专业命理师。
          </p>
        </div>
      </SectionCard>
    </div>
  );
}

// ── 单人结果页 ────────────────────────────────────────────────────────────────
export function SingleBaziResultView({ result, onBack }: SingleProps) {
  return (
    <div className="flex flex-col gap-4 animate-fade-in-up">
      <button type="button" onClick={onBack}
        className="flex items-center gap-1.5 text-sm transition-opacity hover:opacity-80 active:scale-95"
        style={{ color: GOLD_DIM }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 18 9 12 15 6"/>
        </svg>
        重新排盘
      </button>
      <SingleResultBody result={result} />
      <div className="h-4" />
    </div>
  );
}

// ── 双人合盘结果页 ────────────────────────────────────────────────────────────
export function DoubleBaziResultView({ result, onBack }: DoubleProps) {
  const scoreColor = result.score >= 85 ? '#4ade80' : result.score >= 70 ? GOLD : '#f87171';

  return (
    <div className="flex flex-col gap-4 animate-fade-in-up">
      <button type="button" onClick={onBack}
        className="flex items-center gap-1.5 text-sm transition-opacity hover:opacity-80 active:scale-95"
        style={{ color: GOLD_DIM }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 18 9 12 15 6"/>
        </svg>
        重新排盘
      </button>

      {/* 合盘综合评分 */}
      <div className="rounded-xl px-5 py-5 text-center" style={{ background: CARD_BG, border: `1px solid ${CARD_BORDER}`, backdropFilter: "blur(4px)" }}>
        <p className="text-xs mb-2" style={{ color: GOLD_DIM }}>双人合盘综合评分</p>
        <div className="text-5xl font-black mb-1" style={{ color: scoreColor, fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif" }}>
          {result.score}
        </div>
        <div className="text-lg font-bold" style={{ color: GOLD }}>{result.rating}</div>
        <div className="mt-3 flex justify-center gap-2 text-xs" style={{ color: "rgba(200,168,75,0.5)" }}>
          <span>{result.person1.name} · {result.person1.riZhu}</span>
          <span>×</span>
          <span>{result.person2.name} · {result.person2.riZhu}</span>
        </div>
      </div>

      {/* 五行互补对比 */}
      <SectionCard title="五行互补分析" icon={
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
        </svg>
      }>
        {(['木', '火', '土', '金', '水'] as const).map(wx => {
          const v1 = result.person1.wuXing[wx] ?? 0;
          const v2 = result.person2.wuXing[wx] ?? 0;
          const color = WU_XING_COLOR[wx];
          return (
            <div key={wx} className="flex items-center gap-2 mb-2">
              <span className="w-4 text-xs font-bold shrink-0" style={{ color }}>{wx}</span>
              <div className="flex-1 flex gap-1 items-center">
                <div className="flex-1 h-2 rounded-full overflow-hidden flex justify-end" style={{ background: "rgba(255,255,255,0.04)" }}>
                  <div className="h-full rounded-full" style={{ width: `${Math.min(100, v1 * 20)}%`, background: color, opacity: 0.8 }} />
                </div>
                <span className="text-[10px] w-5 text-center shrink-0" style={{ color: GOLD_DIM }}>{wx}</span>
                <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.04)" }}>
                  <div className="h-full rounded-full" style={{ width: `${Math.min(100, v2 * 20)}%`, background: color, opacity: 0.6 }} />
                </div>
              </div>
              <div className="flex gap-1 text-[10px] shrink-0" style={{ color: GOLD_DIM }}>
                <span>{v1.toFixed(1)}</span>
                <span>/</span>
                <span>{v2.toFixed(1)}</span>
              </div>
            </div>
          );
        })}
        <div className="mt-2 flex justify-between text-[10px]" style={{ color: "rgba(200,168,75,0.4)" }}>
          <span>{result.person1.name}</span>
          <span>{result.person2.name}</span>
        </div>
      </SectionCard>

      {/* 两人命盘 */}
      <div className="rounded-xl px-4 py-3" style={{ background: CARD_BG, border: `1px solid ${CARD_BORDER}`, backdropFilter: "blur(4px)" }}>
        <p className="text-sm mb-3" style={{ color: GOLD_DIM }}>
          {result.person1.name} 的命盘
        </p>
        <SingleResultBody result={result.person1} compact />
      </div>

      <div className="rounded-xl px-4 py-3" style={{ background: CARD_BG, border: `1px solid ${CARD_BORDER}`, backdropFilter: "blur(4px)" }}>
        <p className="text-sm mb-3" style={{ color: GOLD_DIM }}>
          {result.person2.name} 的命盘
        </p>
        <SingleResultBody result={result.person2} compact />
      </div>

      <div className="h-4" />
    </div>
  );
}

// ── 默认导出（向后兼容） ──────────────────────────────────────────────────────
export default SingleBaziResultView;
