/*
 * 八字排盘结果组件 v2
 * 墨金风格：命盘表格 + 五行柱状图 + 身强弱 + 喜忌神 + 神煞 + 大运 + 双人合盘
 */
import { useState, useRef, useMemo, useEffect } from "react";
import { toast } from "sonner";
import { Streamdown } from "streamdown";
import { trpc } from "@/lib/trpc";
import {
  SingleBaziResult, DoubleBaziResult, ScoreDimension,
  DailyFortune,
  WU_XING_COLOR, WU_XING_BG, DI_ZHI_CANG_GAN,
  calcDailyFortune,
} from "@/lib/bazi";

async function saveAsImage(el: HTMLElement, filename: string) {
  try {
    const html2canvas = (await import('html2canvas')).default;
    const contentCanvas = await html2canvas(el, {
      backgroundColor: '#0e0c09',
      scale: 2,
      useCORS: true,
      logging: false,
    });

    // 创建最终画布（内容 + 底部水印条）
    const WATERMARK_H = 64; // 水印条高度（未缩放）
    const scale = 2;
    const wh = WATERMARK_H * scale;
    const finalCanvas = document.createElement('canvas');
    finalCanvas.width = contentCanvas.width;
    finalCanvas.height = contentCanvas.height + wh;

    const ctx = finalCanvas.getContext('2d')!;

    // 绘制内容
    ctx.drawImage(contentCanvas, 0, 0);

    // 水印条背景
    const barY = contentCanvas.height;
    ctx.fillStyle = '#0a0804';
    ctx.fillRect(0, barY, finalCanvas.width, wh);

    // 分隔线
    ctx.strokeStyle = 'rgba(200,168,75,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, barY);
    ctx.lineTo(finalCanvas.width, barY);
    ctx.stroke();

    // 绘制太极 SVG 图标（内联 SVG 转 Image）
    const svgSize = 28 * scale;
    const iconX = 28 * scale;
    const iconY = barY + (wh - svgSize) / 2;
    const svgStr = `<svg xmlns="http://www.w3.org/2000/svg" width="${svgSize}" height="${svgSize}" viewBox="0 0 100 100" fill="none">
      <circle cx="50" cy="50" r="46" stroke="rgba(200,168,75,0.4)" stroke-width="2"/>
      <path d="M50 4 A46 46 0 0 1 50 96 A23 23 0 0 1 50 50 A23 23 0 0 0 50 4Z" fill="rgba(200,168,75,0.18)"/>
      <circle cx="50" cy="27" r="11.5" fill="rgba(200,168,75,0.18)" stroke="rgba(200,168,75,0.35)" stroke-width="1.5"/>
      <circle cx="50" cy="73" r="11.5" fill="rgba(200,168,75,0.04)" stroke="rgba(200,168,75,0.35)" stroke-width="1.5"/>
      <circle cx="50" cy="27" r="4" fill="rgba(200,168,75,0.85)"/>
      <circle cx="50" cy="73" r="4" fill="rgba(200,168,75,0.3)"/>
    </svg>`;
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml' });
    const svgUrl = URL.createObjectURL(svgBlob);
    await new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, iconX, iconY, svgSize, svgSize);
        URL.revokeObjectURL(svgUrl);
        resolve();
      };
      img.onerror = () => { URL.revokeObjectURL(svgUrl); resolve(); };
      img.src = svgUrl;
    });

    // 品牌名称 Orasage
    const textX = iconX + svgSize + 16 * scale;
    const centerY = barY + wh / 2;
    ctx.font = `600 ${18 * scale}px 'Georgia', 'Times New Roman', serif`;
    ctx.fillStyle = 'rgba(240,208,128,0.92)';
    ctx.textBaseline = 'middle';
    ctx.fillText('Orasage', textX, centerY - 6 * scale);

    // 副标题
    ctx.font = `400 ${10 * scale}px 'Arial', sans-serif`;
    ctx.fillStyle = 'rgba(200,168,75,0.45)';
    ctx.fillText('orasage.com  ·  八字命盘 · 合盘分析', textX, centerY + 10 * scale);

    // 右侧真实二维码（qrcode 库生成）
    const qrSize = 44 * scale;
    const qrX = finalCanvas.width - qrSize - 20 * scale;
    const qrY = barY + (wh - qrSize) / 2;
    try {
      const QRCode = (await import('qrcode')).default;
      // 生成二维码到临时 canvas
      const qrCanvas = document.createElement('canvas');
      await QRCode.toCanvas(qrCanvas, 'https://orasage.com', {
        width: qrSize,
        margin: 1,
        color: {
          dark: '#c8a84b',   // 金色模块
          light: '#0a0804',  // 深色背景，与水印条融合
        },
      });
      ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);
    } catch {
      // 生成失败时降级为占位框
      ctx.strokeStyle = 'rgba(200,168,75,0.3)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(qrX, qrY, qrSize, qrSize);
    }

    const link = document.createElement('a');
    link.download = filename;
    link.href = finalCanvas.toDataURL('image/png');
    link.click();
    toast.success('命盘图片已保存');
  } catch (e) {
    console.error(e);
    toast.error('保存失败，请截图保存');
  }
}
// ── 类型 ──────────────────────────────────────────────────────────────────────
interface SingleProps {
  result: SingleBaziResult;
  onBack: () => void;
  onStartDouble?: () => void;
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
const CARD_BG = "rgba(14,10,4,0.88)";
const CARD_BORDER = "rgba(200,168,75,0.18)";

// ── 五行雷达图（SVG五边形） ──────────────────────────────────────────────────────
function WuXingRadar({
  data1, data2, name1, name2,
}: {
  data1: Record<string, number>;
  data2?: Record<string, number>;
  name1: string;
  name2?: string;
}) {
  const SIZE = 140;
  const CX = SIZE / 2;
  const CY = SIZE / 2;
  const R = 52;
  const LABELS = ['木', '火', '土', '金', '水'];
  // 五个顶点角度：从顶部(-90°)开始，顺时针
  const angles = LABELS.map((_, i) => (i * 72 - 90) * (Math.PI / 180));

  // 将五行值（0-5）归一化到 0-1
  const maxVal = 5;
  const toXY = (vals: Record<string, number>, idx: number) => {
    const v = Math.min(maxVal, vals[LABELS[idx]] ?? 0) / maxVal;
    return {
      x: CX + R * v * Math.cos(angles[idx]),
      y: CY + R * v * Math.sin(angles[idx]),
    };
  };

  const polyPoints = (vals: Record<string, number>) =>
    LABELS.map((_, i) => {
      const p = toXY(vals, i);
      return `${p.x},${p.y}`;
    }).join(' ');

  // 背景网格（20%, 40%, 60%, 80%, 100%）
  const gridLevels = [0.2, 0.4, 0.6, 0.8, 1.0];

  return (
    <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} style={{ overflow: 'visible' }}>
      {/* 背景网格 */}
      {gridLevels.map((level) => (
        <polygon key={level}
          points={LABELS.map((_, i) => {
            const x = CX + R * level * Math.cos(angles[i]);
            const y = CY + R * level * Math.sin(angles[i]);
            return `${x},${y}`;
          }).join(' ')}
          fill="none"
          stroke="rgba(200,168,75,0.1)"
          strokeWidth="0.8"
        />
      ))}
      {/* 轴线 */}
      {LABELS.map((_, i) => (
        <line key={i}
          x1={CX} y1={CY}
          x2={CX + R * Math.cos(angles[i])}
          y2={CY + R * Math.sin(angles[i])}
          stroke="rgba(200,168,75,0.12)" strokeWidth="0.8"
        />
      ))}
      {/* 第二人数据（若有，先画底层） */}
      {data2 && (
        <polygon
          points={polyPoints(data2)}
          fill="rgba(96,165,250,0.12)"
          stroke="rgba(96,165,250,0.6)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      )}
      {/* 第一人数据 */}
      <polygon
        points={polyPoints(data1)}
        fill="rgba(200,168,75,0.15)"
        stroke="rgba(200,168,75,0.85)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* 标签 */}
      {LABELS.map((label, i) => {
        const lx = CX + (R + 14) * Math.cos(angles[i]);
        const ly = CY + (R + 14) * Math.sin(angles[i]);
        return (
          <text key={label} x={lx} y={ly}
            textAnchor="middle" dominantBaseline="middle"
            fontSize="10" fontWeight="700"
            fill={WU_XING_COLOR[label]}
          >{label}</text>
        );
      })}
      {/* 数据点 */}
      {LABELS.map((_, i) => {
        const p = toXY(data1, i);
        return <circle key={i} cx={p.x} cy={p.y} r="2.5" fill="rgba(200,168,75,0.9)" />;
      })}
      {data2 && LABELS.map((_, i) => {
        const p = toXY(data2!, i);
        return <circle key={i} cx={p.x} cy={p.y} r="2.5" fill="rgba(96,165,250,0.9)" />;
      })}
    </svg>
  );
}

// ── 合盘评分维度明细 ──────────────────────────────────────────────────────────
function ScoreDetailsPanel({ details }: { details: ScoreDimension[] }) {
  return (
    <div className="flex flex-col gap-2">
      {details.map((d) => {
        const pct = d.score;
        const color = pct >= 75 ? '#4ade80' : pct >= 55 ? GOLD : '#f87171';
        return (
          <div key={d.label}>
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold" style={{ color: GOLD_DIM }}>{d.label}</span>
                <span className="text-[10px]" style={{ color: 'rgba(200,168,75,0.35)' }}>
                  ×{(d.weight * 100).toFixed(0)}%
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px]" style={{ color: 'rgba(200,168,75,0.45)' }}>{d.detail}</span>
                <span className="text-xs font-bold tabular-nums" style={{ color, minWidth: 28, textAlign: 'right' }}>{pct}</span>
              </div>
            </div>
            <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.05)' }}>
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${color}80, ${color})` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── 子组件 ────────────────────────────────────────────────────────────────────

/** 通用信息卡片（用于命盘各区块展示） */
function InfoCard({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="rounded-sm px-4 py-4" style={{ background: CARD_BG, border: `1px solid ${CARD_BORDER}` }}>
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

// ── 单人结果预览（计费墙前展示的内容）────────────────────────────────────────
function SingleResultBodyPreview({ result }: { result: SingleBaziResult }) {
  const pillars = [result.year, result.month, result.day, result.hour];
  const shenshaCnt = Object.keys(result.shensha ?? {}).length;
  const wxEntries = Object.entries(result.wuXing) as [string, number][];
  const totalWx = wxEntries.reduce((s, [, v]) => s + v, 0);
  return (
    <div className="flex flex-col gap-4">
      {/* 命盘头部 */}
      <div className="rounded-sm px-4 py-4" style={{ background: CARD_BG, border: `1px solid ${CARD_BORDER}` }}>
        <div className="flex items-start justify-between">
          <div>
            <p className="text-lg font-bold" style={{ color: GOLD, fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif" }}>
              {result.name}
            </p>
            <p className="text-xs mt-0.5" style={{ color: GOLD_DIM }}>
              {result.gender === "male" ? "男命" : "女命"} · {result.birthStr}
            </p>
            {result.birthCity && result.birthLng !== undefined && (
              <p className="text-xs mt-1 flex items-center gap-1.5" style={{ color: "rgba(200,168,75,0.45)", fontSize: "0.67rem", letterSpacing: "0.05em" }}>
                <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
                </svg>
                {result.birthCity} · 东经{result.birthLng.toFixed(1)}°
                {result.trueSolarOffset !== undefined && result.trueSolarOffset !== 0 && (
                  <span style={{ color: result.trueSolarOffset > 0 ? "rgba(96,165,250,0.7)" : "rgba(251,191,36,0.7)" }}>
                    · 真太阳时{result.trueSolarOffset > 0 ? '+' : ''}{result.trueSolarOffset}分钟
                  </span>
                )}
                {result.trueSolarOffset === 0 && (
                  <span style={{ color: "rgba(200,168,75,0.35)" }}>· 无需修正</span>
                )}
              </p>
            )}
          </div>
          <div className="text-right">
            <p className="text-xs" style={{ color: "rgba(200,168,75,0.4)" }}>日主</p>
            <p className="text-2xl font-black" style={{ color: GOLD, fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif" }}>
              {result.riZhu}
            </p>
          </div>
        </div>
      </div>
      {/* 八字命盘 */}
      <InfoCard title="八字命盘" icon={
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/>
        </svg>
      }>
        <div className="flex gap-2 justify-around pt-3">
          {pillars.map((p, i) => (
            <GanZhiCell key={i} gan={p.gan} zhi={p.zhi} label={PILLAR_LABELS[i]} isDay={i === 2} shiShen={result.shiShen} />
          ))}
        </div>
      </InfoCard>
      {/* 命局分析 */}
      <InfoCard title="命局分析" icon={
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
            <span className="text-base font-bold" style={{ color: result.strength === "身强" ? "#4ade80" : result.strength === "身弱" ? "#f87171" : GOLD }}>
              {result.strength}
            </span>
          </div>
          <div className="flex flex-col items-center gap-1 rounded-lg py-2.5"
            style={{ background: "rgba(200,168,75,0.08)", border: `1px solid ${GOLD_FAINT}` }}>
            <span className="text-[10px]" style={{ color: "rgba(200,168,75,0.45)" }}>神煞</span>
            <span className="text-base font-bold" style={{ color: GOLD }}>{shenshaCnt > 0 ? `${shenshaCnt}项` : "无"}</span>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-lg px-3 py-2" style={{ background: "rgba(74,222,128,0.06)", border: "1px solid rgba(74,222,128,0.2)" }}>
            <p className="text-[10px] mb-1" style={{ color: "rgba(74,222,128,0.6)" }}>喜用神</p>
            <p className="text-sm font-bold" style={{ color: "#4ade80" }}>
              {result.favorable.length > 0 ? result.favorable.join(" / ") : "均衡"}
            </p>
          </div>
          <div className="rounded-lg px-3 py-2" style={{ background: "rgba(248,113,113,0.06)", border: "1px solid rgba(248,113,113,0.2)" }}>
            <p className="text-[10px] mb-1" style={{ color: "rgba(248,113,113,0.6)" }}>忌神</p>
            <p className="text-sm font-bold" style={{ color: "#f87171" }}>
              {result.unfavorable.length > 0 ? result.unfavorable.join(" / ") : "均衡"}
            </p>
          </div>
        </div>
      </InfoCard>
      {/* 五行分析 */}
      <InfoCard title="五行分析" icon={
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
        </svg>
      }>
        <div className="flex items-center gap-4">
          <div className="shrink-0">
            <WuXingRadar data1={result.wuXing as unknown as Record<string, number>} name1={result.name} />
          </div>
          <div className="flex-1 flex flex-col gap-2 min-w-0">
            {wxEntries.map(([label, value]) => (
              <WuXingBar key={label} label={label} value={value} max={totalWx} />
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5 mt-3 pt-3" style={{ borderTop: "1px solid rgba(200,168,75,0.1)" }}>
          {wxEntries.sort((a, b) => b[1] - a[1]).map(([label, value]) => (
            <span key={label} className="text-xs px-2 py-1 rounded-full"
              style={{ background: WU_XING_BG[label], color: WU_XING_COLOR[label], border: `1px solid ${WU_XING_COLOR[label]}30` }}>
              {label} {value % 1 === 0 ? value : value.toFixed(1)}
            </span>
          ))}
        </div>
      </InfoCard>
    </div>
  );
}
// ── 计费墙组件 ────────────────────────────────────────────────────────────────
function PaywallOverlay({ onUnlock, onStartDouble, result }: { onUnlock: () => void; onStartDouble?: () => void; result: SingleBaziResult }) {
  return (
    <div className="relative overflow-hidden rounded-sm" style={{ marginTop: -8 }}>
      {/* 模糊遮挡层 */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 10,
          background: "linear-gradient(to bottom, transparent 0%, rgba(14,12,9,0.72) 22%, rgba(14,12,9,0.97) 52%, #0e0c09 100%)",
          backdropFilter: "blur(2px)",
          WebkitBackdropFilter: "blur(2px)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "flex-end",
          paddingBottom: 28,
          paddingLeft: 20,
          paddingRight: 20,
        }}
      >
        {/* 锁图标 */}
        <div className="mb-3" style={{ opacity: 0.9 }}>
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#c8a84b" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
            <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
          </svg>
        </div>
        {/* 标题 */}
        <p className="text-base font-bold mb-1 text-center" style={{ color: GOLD, fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif", letterSpacing: "0.12em" }}>
          完整命盘待解锁
        </p>
        <p className="text-xs text-center mb-5" style={{ color: "rgba(200,168,75,0.5)", lineHeight: 1.7 }}>
          大运排列、神煞分析、命理小结属于深度解读内容
          <br />解锁后可查看完整命盘分析
        </p>
        {/* 解锁按钮 */}
        <button
          type="button"
          onClick={onUnlock}
          className="w-full py-3 rounded-sm text-sm font-bold tracking-widest transition-all active:scale-95"
          style={{
            background: "linear-gradient(135deg, #c8a84b 0%, #f0d080 50%, #c8a84b 100%)",
            color: "#0e0c09",
            fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif",
            letterSpacing: "0.18em",
            boxShadow: "0 0 18px rgba(200,168,75,0.35)",
          }}
        >
          解锁完整命盘 · 免费体验
        </button>
        {/* 与TA合盘按钮 */}
        {onStartDouble && (
          <button
            type="button"
            onClick={onStartDouble}
            className="w-full mt-2.5 py-2.5 rounded-sm text-sm font-bold tracking-widest transition-all active:scale-95 flex items-center justify-center gap-2"
            style={{
              background: "transparent",
              color: GOLD,
              border: `1px solid rgba(200,168,75,0.4)`,
              fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif",
              letterSpacing: "0.12em",
            }}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
              <circle cx="9" cy="7" r="4"/>
              <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
              <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
            </svg>
            与TA合盘
          </button>
        )}
      </div>
      {/* 被遮挡的预览内容（模糊层下方） */}
      <div style={{ filter: "blur(3px)", pointerEvents: "none", userSelect: "none" }}>
        <div className="flex flex-col gap-4">
          {/* 大运预览 */}
          <div className="rounded-sm px-4 py-4" style={{ background: CARD_BG, border: `1px solid ${CARD_BORDER}` }}>
            <h3 className="text-sm mb-3" style={{ color: GOLD_DIM }}>大运排列</h3>
            <div className="grid grid-cols-4 gap-2">
              {["甲子","丙寅","戊辰","庚午"].map((s, i) => (
                <div key={i} className="flex flex-col items-center gap-1 rounded-lg py-2.5"
                  style={{ background: "rgba(200,168,75,0.08)", border: `1px solid rgba(200,168,75,0.15)` }}>
                  <span className="text-[10px]" style={{ color: "rgba(200,168,75,0.5)" }}>{i+1}运</span>
                  <span className="text-base font-bold" style={{ color: GOLD }}>{s[0]}</span>
                  <span className="text-base font-bold" style={{ color: "#c8a84b" }}>{s[1]}</span>
                </div>
              ))}
            </div>
          </div>
          {/* 命理小结预览 */}
          <div className="rounded-sm px-4 py-4" style={{ background: CARD_BG, border: `1px solid ${CARD_BORDER}` }}>
            <h3 className="text-sm mb-3" style={{ color: GOLD_DIM }}>命理小结</h3>
            <div className="space-y-2">
              <p className="text-xs" style={{ color: "rgba(200,168,75,0.45)", lineHeight: 1.8 }}>{result.mingLiSummary.overview}</p>
              <p className="text-xs" style={{ color: "rgba(200,168,75,0.35)", lineHeight: 1.8 }}>✨ {result.mingLiSummary.personality.slice(0, 40)}……</p>
            </div>
          </div>
        </div>
      </div>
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
              {result.birthCity && result.birthLng !== undefined && (
                <p className="text-xs mt-1 flex items-center gap-1.5" style={{ color: "rgba(200,168,75,0.4)", fontSize: "0.67rem", letterSpacing: "0.05em" }}>
                  <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
                  </svg>
                  {result.birthCity} · 东经{result.birthLng.toFixed(1)}°
                  {result.trueSolarOffset !== undefined && result.trueSolarOffset !== 0 && (
                    <span style={{ color: result.trueSolarOffset > 0 ? "rgba(96,165,250,0.7)" : "rgba(251,191,36,0.7)" }}>
                      · 真太阳时{result.trueSolarOffset > 0 ? '+' : ''}{result.trueSolarOffset}分钟
                    </span>
                  )}
                  {result.trueSolarOffset === 0 && (
                    <span style={{ color: "rgba(200,168,75,0.3)" }}>· 无需修正</span>
                  )}
                </p>
              )}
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
      <InfoCard title="八字命盘" icon={
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/>
        </svg>
      }>
        <div className="flex gap-2 justify-around pt-3">
          {pillars.map((p, i) => (
            <GanZhiCell key={i} gan={p.gan} zhi={p.zhi} label={PILLAR_LABELS[i]} isDay={i === 2} shiShen={result.shiShen} />
          ))}
        </div>
      </InfoCard>

      {/* 身强弱 + 喜忌神 */}
      <InfoCard title="命局分析" icon={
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
      </InfoCard>

      {/* 五行分析 */}
      <InfoCard title="五行分析" icon={
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
        </svg>
      }>
        <div className="flex items-center gap-4">
          <div className="shrink-0">
            <WuXingRadar data1={result.wuXing as unknown as Record<string, number>} name1={result.name} />
          </div>
          <div className="flex-1 flex flex-col gap-2 min-w-0">
            {wxEntries.map(([label, value]) => (
              <WuXingBar key={label} label={label} value={value} max={totalWx} />
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5 mt-3 pt-3" style={{ borderTop: "1px solid rgba(200,168,75,0.1)" }}>
          {wxEntries.sort((a, b) => b[1] - a[1]).map(([label, value]) => (
            <span key={label} className="text-xs px-2 py-1 rounded-full"
              style={{ background: WU_XING_BG[label], color: WU_XING_COLOR[label], border: `1px solid ${WU_XING_COLOR[label]}30` }}>
              {label} {value % 1 === 0 ? value : value.toFixed(1)}
            </span>
          ))}
        </div>
      </InfoCard>

      {/* 神煞 */}
      {shenshaCnt > 0 && (
        <InfoCard title="神煞" icon={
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
        </InfoCard>
      )}

      {/* 大运 */}
      <InfoCard title="大运排列" icon={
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
      </InfoCard>

      {/* 命理小结 */}
      <InfoCard title="命理小结" icon={
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
        </svg>
      }>
        <div className="space-y-4">
          {/* 命局概述 */}
          <div className="rounded-lg px-4 py-3" style={{ background: 'rgba(200,168,75,0.06)', border: '1px solid rgba(200,168,75,0.15)' }}>
            <p className="text-xs leading-relaxed" style={{ color: GOLD_DIM }}>{result.mingLiSummary.overview}</p>
          </div>
          {/* 三维解读 */}
          {([
            { label: '性格特征', icon: '✨', text: result.mingLiSummary.personality },
            { label: '事业方向', icon: '⛄', text: result.mingLiSummary.career },
            { label: '感情倾向', icon: '♥', text: result.mingLiSummary.relationship },
          ] as const).map(({ label, icon, text }) => (
            <div key={label}>
              <div className="flex items-center gap-1.5 mb-1.5">
                <span className="text-[10px]">{icon}</span>
                <span className="text-[11px] font-semibold tracking-widest" style={{ color: GOLD }}>{label}</span>
              </div>
              <p className="text-xs leading-relaxed pl-4" style={{ color: GOLD_DIM, borderLeft: '2px solid rgba(200,168,75,0.2)' }}>{text}</p>
            </div>
          ))}
          {/* 运势提示 */}
          <div className="rounded-lg px-4 py-3" style={{ background: 'rgba(200,168,75,0.04)', border: '1px solid rgba(200,168,75,0.1)' }}>
            <div className="flex items-center gap-1.5 mb-1.5">
              <span className="text-[10px]">★</span>
              <span className="text-[11px] font-semibold tracking-widest" style={{ color: 'rgba(200,168,75,0.6)' }}>运势提示</span>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'rgba(200,168,75,0.45)' }}>{result.mingLiSummary.fortune}</p>
          </div>
          <p className="text-[10px] pt-0.5" style={{ color: 'rgba(200,168,75,0.25)' }}>
            ※ 以上分析仅供参考，命理之道博大精深，如需深度解读请和询专业命理师。
          </p>
        </div>
      </InfoCard>
    </div>
  );
}

// ── 今日运势卡片 ────────────────────────────────────────────────────────────────
function DailyFortuneCard({ fortune }: { fortune: DailyFortune }) {
  const scoreColor = fortune.overallScore >= 85 ? '#4ade80'
    : fortune.overallScore >= 70 ? GOLD
    : fortune.overallScore >= 50 ? GOLD_DIM
    : '#f87171';
  const labelBg: Record<string, string> = {
    '大吉': 'rgba(74,222,128,0.12)', '吉': 'rgba(200,168,75,0.12)',
    '平': 'rgba(200,168,75,0.07)', '小凶': 'rgba(248,113,113,0.08)', '凶': 'rgba(248,113,113,0.14)',
  };
  return (
    <InfoCard title="今日运势" icon={
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="5"/>
        <line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/>
        <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
        <line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/>
        <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
      </svg>
    }>
      <div className="space-y-4">
        {/* 日期和日柱 */}
        <div className="flex items-center justify-between">
          <span className="text-xs" style={{ color: GOLD_DIM }}>{fortune.date}</span>
          <div className="flex items-center gap-2">
            <span className="text-xs" style={{ color: 'rgba(200,168,75,0.5)' }}>今日日柱</span>
            <span className="text-lg font-bold" style={{ color: GOLD, fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif", letterSpacing: '0.1em' }}>
              {fortune.todayGan}{fortune.todayZhi}
            </span>
            <span className="text-xs px-1.5 py-0.5 rounded" style={{ background: 'rgba(200,168,75,0.1)', color: GOLD_DIM }}>{fortune.todayWx}行</span>
          </div>
        </div>
        {/* 综合得分 */}
        <div className="flex items-center gap-4 rounded-lg px-4 py-3" style={{ background: labelBg[fortune.overallLabel] ?? 'rgba(200,168,75,0.07)', border: '1px solid rgba(200,168,75,0.15)' }}>
          <div className="text-center" style={{ minWidth: 56 }}>
            <div className="text-3xl font-bold" style={{ color: scoreColor, fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif" }}>{fortune.overallScore}</div>
            <div className="text-xs mt-0.5 font-semibold tracking-widest" style={{ color: scoreColor }}>{fortune.overallLabel}</div>
          </div>
          <p className="text-xs leading-relaxed flex-1" style={{ color: GOLD_DIM }}>{fortune.overallTip}</p>
        </div>
        {/* 四维度 */}
        <div className="grid grid-cols-2 gap-2">
          {fortune.dimensions.map(dim => {
            const dc = dim.score >= 70 ? '#4ade80' : dim.score >= 50 ? GOLD : '#f87171';
            return (
              <div key={dim.label} className="rounded-lg px-3 py-2.5" style={{ background: 'rgba(200,168,75,0.05)', border: '1px solid rgba(200,168,75,0.1)' }}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-semibold" style={{ color: GOLD }}>{dim.label}</span>
                  <span className="text-[11px] font-bold" style={{ color: dc }}>{dim.score}</span>
                </div>
                <div className="rounded-full overflow-hidden" style={{ height: 3, background: 'rgba(200,168,75,0.12)' }}>
                  <div className="h-full rounded-full transition-all" style={{ width: `${dim.score}%`, background: dc }} />
                </div>
                <p className="text-[10px] mt-1.5 leading-relaxed" style={{ color: 'rgba(200,168,75,0.45)' }}>{dim.tip}</p>
              </div>
            );
          })}
        </div>
        {/* 幸运提示 */}
        <div className="flex items-center gap-4 text-xs" style={{ color: GOLD_DIM }}>
          <span>✨ 幸运颜色：<span style={{ color: GOLD }}>{fortune.luckyColor}</span></span>
          <span>★ 幸运方位：<span style={{ color: GOLD }}>{fortune.luckyDirection}</span></span>
        </div>
        {/* 宜忌 */}
        <p className="text-[11px] leading-relaxed" style={{ color: 'rgba(200,168,75,0.4)', borderTop: '1px solid rgba(200,168,75,0.1)', paddingTop: 10 }}>{fortune.avoidTip}</p>
      </div>
    </InfoCard>
  );
}

// ── 打字机动画 Hook ──────────────────────────────────────────────────────────
function useTypewriter(text: string | undefined, speed = 18) {
  const [displayed, setDisplayed] = useState("");

  useEffect(() => {
    if (!text) {
      setDisplayed("");
      return;
    }
    // Reset to empty immediately when new text arrives
    setDisplayed("");
    let i = 0;
    const interval = setInterval(() => {
      i += 3; // advance 3 chars per tick for snappy feel
      setDisplayed(text.slice(0, i));
      if (i >= text.length) clearInterval(interval);
    }, speed);
    return () => clearInterval(interval);
  }, [text, speed]);

  return displayed;
}

// ── AI 解读面板 ──────────────────────────────────────────────────────────────

/** 八卦装饰符 SVG */
function BaguaDecor({ size = 20, opacity = 0.35 }: { size?: number; opacity?: number }) {
  const degs = [0,45,90,135,180,225,270,315];
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" style={{ opacity }}>
      <circle cx="50" cy="50" r="44" stroke="rgba(200,168,75,1)" strokeWidth="2"/>
      <path d="M50 6 A44 44 0 0 1 50 94 A22 22 0 0 1 50 50 A22 22 0 0 0 50 6Z" fill="rgba(200,168,75,0.25)"/>
      <circle cx="50" cy="28" r="11" fill="rgba(200,168,75,0.2)" />
      <circle cx="50" cy="72" r="11" fill="rgba(200,168,75,0.08)" />
      <circle cx="50" cy="28" r="4" fill="rgba(200,168,75,0.9)" />
      <circle cx="50" cy="72" r="4" fill="rgba(200,168,75,0.3)" />
      {degs.map((deg, i) => (
        <g key={i} transform={`rotate(${deg} 50 50)`}>
          <line x1="50" y1="2" x2="50" y2="10" stroke="rgba(200,168,75,1)" strokeWidth="2.5" strokeLinecap="round"/>
        </g>
      ))}
    </svg>
  );
}

/** 装饰分隔线 */
function GoldDivider() {
  return (
    <div className="flex items-center justify-center gap-1.5">
      {[0,1,2,3,4].map(i => (
        <div key={i} style={{
          width: i === 2 ? 18 : i === 1 || i === 3 ? 7 : 3,
          height: 1,
          background: i === 2 ? "rgba(200,168,75,0.7)" : "rgba(200,168,75,0.22)",
        }} />
      ))}
    </div>
  );
}
// ─── 章节图标映射 ────────────────────────────────────────────────────────────────

const SECTION_ICONS: Record<string, React.ReactElement> = {
  default: (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/>
    </svg>
  ),
};

function getSectionIcon(title: string): React.ReactElement {
  const t = title;
  if (t.includes("总览") || t.includes("总评") || t.includes("缘分")) {
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/><line x1="2" y1="12" x2="22" y2="12"/>
      </svg>
    );
  }
  if (t.includes("性格") || t.includes("天赋") || t.includes("互动")) {
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
      </svg>
    );
  }
  if (t.includes("事业") || t.includes("财富")) {
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
      </svg>
    );
  }
  if (t.includes("感情") || t.includes("关系") || t.includes("婚姻")) {
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
      </svg>
    );
  }
  if (t.includes("健康") || t.includes("能量") || t.includes("五行")) {
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
      </svg>
    );
  }
  if (t.includes("大运") || t.includes("指引") || t.includes("建议") || t.includes("功课")) {
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
      </svg>
    );
  }
  if (t.includes("一句话") || t.includes("总结")) {
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
      </svg>
    );
  }
  return SECTION_ICONS.default;
}

/** 从内容中提取关键词标签 */
function extractKeywords(content: string): string[] {
  const matches: string[] = [];
  const quoted = content.match(/[「」『』【】]([^「」『』【】]{2,8})[「」『』【】]/g);
  if (quoted) {
    quoted.slice(0, 3).forEach(m => {
      const inner = m.replace(/[「」『』【】]/g, "").trim();
      if (inner) matches.push(inner);
    });
  }
  if (matches.length < 2) {
    const firstLine = content.split("\n")[0];
    const words = firstLine.match(/[\u4e00-\u9fa5]{2,4}/g);
    if (words) {
      words.slice(0, 3 - matches.length).forEach(w => {
        if (!matches.includes(w)) matches.push(w);
      });
    }
  }
  return matches.slice(0, 3);
}

/** 从内容中提取引言（第一句话） */
function extractQuote(content: string): string {
  const firstSentence = content.split(/[。！？\n]/)[0];
  if (firstSentence && firstSentence.length >= 8 && firstSentence.length <= 40) {
    return firstSentence.trim();
  }
  return "";
}

/** 单节折叠卡片 — 视觉升级版 */
function SectionCard({
  index, title, content, isOpen, onToggle,
  G_MID, G_DIM, G_FAINT, G_GHOST, SERIF, isLast,
}: {
  index: number;
  title: string;
  content: string;
  isOpen: boolean;
  onToggle: () => void;
  G_MID: string;
  G_DIM: string;
  G_FAINT: string;
  G_GHOST: string;
  SERIF: string;
  isLast: boolean;
}) {
  const keywords = extractKeywords(content);
  const quote = extractQuote(content);

  const sectionAccents = [
    "rgba(200,168,75,0.12)",
    "rgba(100,160,200,0.08)",
    "rgba(180,140,60,0.10)",
    "rgba(200,80,100,0.07)",
    "rgba(80,180,120,0.07)",
    "rgba(160,100,200,0.07)",
    "rgba(200,168,75,0.08)",
  ];
  const accentBg = sectionAccents[index % sectionAccents.length];

  return (
    <div style={{ borderBottom: isLast ? "none" : `1px solid ${G_FAINT}`, transition: "background 0.3s ease" }}>
      {/* 节标题栏 */}
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center gap-3 px-4 py-3.5 transition-all duration-200 active:scale-[0.99]"
        style={{
          background: isOpen
            ? `linear-gradient(90deg, ${accentBg} 0%, rgba(200,168,75,0.03) 60%, transparent 100%)`
            : "transparent",
          textAlign: "left",
        }}
      >
        {/* 序号圆圈 */}
        <span
          style={{
            flexShrink: 0,
            width: 22,
            height: 22,
            borderRadius: "50%",
            border: `1px solid ${isOpen ? G_MID : G_FAINT}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "0.6rem",
            color: isOpen ? G_MID : "rgba(200,168,75,0.4)",
            fontFamily: SERIF,
            background: isOpen ? "rgba(200,168,75,0.08)" : "transparent",
            transition: "all 0.25s",
            boxShadow: isOpen ? `0 0 8px rgba(200,168,75,0.15)` : "none",
          }}
        >
          {index + 1}
        </span>
        {/* 图标 */}
        <span style={{ color: isOpen ? G_MID : "rgba(200,168,75,0.45)", flexShrink: 0, transition: "color 0.2s" }}>
          {getSectionIcon(title)}
        </span>
        {/* 标题 + 关键词标签 */}
        <div className="flex flex-col gap-1" style={{ flex: 1, minWidth: 0 }}>
          <span
            style={{
              fontFamily: SERIF,
              fontSize: "0.8125rem",
              fontWeight: 600,
              letterSpacing: "0.12em",
              color: isOpen ? "rgba(240,208,128,0.95)" : G_DIM,
              transition: "color 0.2s",
            }}
          >
            {title}
          </span>
          {!isOpen && keywords.length > 0 && (
            <div className="flex gap-1 flex-wrap">
              {keywords.map((kw, i) => (
                <span
                  key={i}
                  style={{
                    fontSize: "0.58rem",
                    padding: "1px 6px",
                    border: `1px solid rgba(200,168,75,0.2)`,
                    color: "rgba(200,168,75,0.45)",
                    fontFamily: SERIF,
                    letterSpacing: "0.08em",
                    background: "rgba(200,168,75,0.04)",
                  }}
                >
                  {kw}
                </span>
              ))}
            </div>
          )}
        </div>
        {/* 展开/收起箭头 */}
        <svg
          width="12" height="12" viewBox="0 0 24 24" fill="none"
          stroke={isOpen ? G_MID : "rgba(200,168,75,0.35)"}
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
          style={{
            flexShrink: 0,
            transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 0.25s cubic-bezier(0.23,1,0.32,1), stroke 0.2s",
          }}
        >
          <polyline points="6 9 12 15 18 9"/>
        </svg>
      </button>

      {/* 节内容（展开时显示） */}
      {isOpen && (
        <div
          className="px-4 pb-5 pt-2"
          style={{ background: `linear-gradient(180deg, ${accentBg} 0%, transparent 40%)` }}
        >
          {/* 引言高亮框 */}
          {quote && (
            <div
              className="mb-3"
              style={{
                padding: "0.625rem 0.875rem",
                borderLeft: `2px solid ${G_MID}`,
                background: "rgba(200,168,75,0.06)",
                position: "relative",
              }}
            >
              <span
                style={{
                  position: "absolute",
                  top: -6,
                  left: 8,
                  fontSize: "1.5rem",
                  color: "rgba(200,168,75,0.25)",
                  fontFamily: "Georgia, serif",
                  lineHeight: 1,
                }}
              >
                "
              </span>
              <p
                style={{
                  fontFamily: SERIF,
                  fontSize: "0.78rem",
                  color: "rgba(240,208,128,0.8)",
                  lineHeight: 1.7,
                  letterSpacing: "0.06em",
                  fontStyle: "italic",
                  margin: 0,
                }}
              >
                {quote}
              </p>
            </div>
          )}

          {/* 正文内容 */}
          <div style={{ position: "relative", paddingLeft: "0.5rem" }}>
            <div
              style={{
                position: "absolute",
                left: 0,
                top: 4,
                bottom: 4,
                width: 1,
                background: `linear-gradient(to bottom, transparent, rgba(200,168,75,0.3) 20%, rgba(200,168,75,0.3) 80%, transparent)`,
              }}
            />
            <div
              style={{
                color: "rgba(240,208,128,0.78)",
                fontSize: "0.8rem",
                lineHeight: 2.0,
                fontFamily: "'Noto Serif SC', 'ZCOOL XiaoWei', serif",
                letterSpacing: "0.04em",
              }}
            >
              <Streamdown>{content}</Streamdown>
            </div>
          </div>

          {/* 底部关键词标签 */}
          {keywords.length > 0 && (
            <div className="flex gap-1.5 flex-wrap mt-3 pt-3" style={{ borderTop: `1px solid rgba(200,168,75,0.1)` }}>
              <span style={{ fontSize: "0.58rem", color: "rgba(200,168,75,0.35)", fontFamily: SERIF, letterSpacing: "0.1em", alignSelf: "center" }}>
                关键词
              </span>
              {keywords.map((kw, i) => (
                <span
                  key={i}
                  style={{
                    fontSize: "0.6rem",
                    padding: "2px 8px",
                    border: `1px solid rgba(200,168,75,0.3)`,
                    color: "rgba(200,168,75,0.65)",
                    fontFamily: SERIF,
                    letterSpacing: "0.1em",
                    background: "rgba(200,168,75,0.06)",
                  }}
                >
                  {kw}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}


function AIAnalysisPanel({
  resultData,
  type,
}: {
  resultData: Record<string, unknown>;
  type: "single" | "couple";
}) {
  const [open, setOpen] = useState(false);
  const analyzeMutation = trpc.bazi.analyze.useMutation({
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    onSuccess: () => {},
    onError: (err) => {
      toast.error("AI 解读失败：" + err.message);
    },
  });

  const sections = analyzeMutation.data?.sections as Array<{ title: string; content: string }> | undefined;
  // 默认展开第一节
  const [openSections, setOpenSections] = useState<Set<number>>(new Set([0]));
  const toggleSection = (idx: number) => {
    setOpenSections(prev => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleAnalyze = () => {
    if (!open) setOpen(true);
    if (!analyzeMutation.data && !analyzeMutation.isPending) {
      analyzeMutation.mutate({ type, resultData });
    }
  };

  const G_MID = "#c8a84b";
  const G_DIM = "rgba(200,168,75,0.6)";
  const G_FAINT = "rgba(200,168,75,0.22)";
  const G_GHOST = "rgba(200,168,75,0.10)";
  const SERIF = "'ZCOOL XiaoWei','Noto Serif SC',serif";

  return (
    <div
      className="overflow-hidden"
      style={{
        border: `1px solid ${G_FAINT}`,
        background: "rgba(10,8,4,0.95)",
        boxShadow: open
          ? "0 0 40px rgba(200,168,75,0.06), inset 0 0 60px rgba(200,168,75,0.02)"
          : "none",
        transition: "box-shadow 0.4s ease",
      }}
    >
      {/* ── 解锁按钮 ── */}
      <button
        type="button"
        onClick={handleAnalyze}
        className="w-full flex items-center justify-center gap-3 transition-all duration-200 active:scale-[0.98]"
        style={{
          padding: "0.875rem 1rem",
          background: open
            ? "linear-gradient(180deg, rgba(200,168,75,0.06) 0%, transparent 100%)"
            : "linear-gradient(135deg, #3d2a08 0%, #7a5c1e 30%, #c8a84b 50%, #7a5c1e 70%, #3d2a08 100%)",
          color: open ? G_DIM : "#0e0c09",
          fontFamily: SERIF,
          fontSize: "0.875rem",
          fontWeight: 800,
          letterSpacing: "0.28em",
          borderBottom: open ? `1px solid ${G_FAINT}` : "none",
        }}
      >
        {/* 左装饰线 */}
        {!open && (
          <span style={{ flex: 1, height: "1px", background: "linear-gradient(to right, transparent, rgba(14,12,9,0.5))" }} />
        )}
        {/* 图标 */}
        {analyzeMutation.isPending ? (
          <svg width="16" height="16" viewBox="0 0 100 100" fill="none" className="animate-spin" style={{ animationDuration: "2s", opacity: 0.8 }}>
            <path d="M50 12 A38 38 0 0 1 50 88 A19 19 0 0 1 50 50 A19 19 0 0 0 50 12Z" fill="rgba(14,12,9,0.6)"/>
            <circle cx="50" cy="31" r="7" fill="rgba(14,12,9,0.8)"/>
            <circle cx="50" cy="69" r="7" fill="rgba(14,12,9,0.3)"/>
            <circle cx="50" cy="31" r="3" fill="rgba(14,12,9,1)"/>
            <circle cx="50" cy="69" r="3" fill="rgba(14,12,9,0.5)"/>
          </svg>
        ) : open ? (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={G_DIM} strokeWidth="1.5">
            <circle cx="12" cy="12" r="10"/>
            <path d="M12 8v4l3 3"/>
          </svg>
        ) : (
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0e0c09" strokeWidth="1.8">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
          </svg>
        )}
        <span>
          {analyzeMutation.isPending
            ? "天机推演中…"
            : analyzeMutation.data
            ? "AI 解读报告"
            : "AI 深度解读"}
        </span>
        {/* 右装饰线 */}
        {!open && (
          <span style={{ flex: 1, height: "1px", background: "linear-gradient(to left, transparent, rgba(14,12,9,0.5))" }} />
        )}
      </button>

      {/* ── 内容区 ── */}
      {open && (
        <div>
          {/* 加载中状态 */}
          {analyzeMutation.isPending && (
            <div className="flex flex-col items-center gap-5 py-10">
              {/* 双圈旋转动画 */}
              <div className="relative" style={{ width: 64, height: 64 }}>
                {/* 外圈虚线慢转 */}
                <svg width="64" height="64" viewBox="0 0 100 100" fill="none"
                  className="absolute inset-0 animate-spin"
                  style={{ animationDuration: "8s", animationTimingFunction: "linear" }}
                >
                  <circle cx="50" cy="50" r="46" stroke={G_FAINT} strokeWidth="1" strokeDasharray="4 7"/>
                </svg>
                {/* 内圈太极快转 */}
                <svg width="64" height="64" viewBox="0 0 100 100" fill="none"
                  className="absolute inset-0 animate-spin"
                  style={{ animationDuration: "3s", animationTimingFunction: "linear" }}
                >
                  <path d="M50 12 A38 38 0 0 1 50 88 A19 19 0 0 1 50 50 A19 19 0 0 0 50 12Z" fill="rgba(200,168,75,0.15)"/>
                  <circle cx="50" cy="31" r="9.5" fill="rgba(200,168,75,0.12)"/>
                  <circle cx="50" cy="69" r="9.5" fill="rgba(200,168,75,0.04)"/>
                  <circle cx="50" cy="31" r="3.5" fill="rgba(200,168,75,0.85)"/>
                  <circle cx="50" cy="69" r="3.5" fill="rgba(200,168,75,0.25)"/>
                </svg>
                {/* 中心光点 */}
                <div className="absolute inset-0 flex items-center justify-center">
                  <div style={{ width: 6, height: 6, borderRadius: "50%", background: G_MID, boxShadow: `0 0 12px ${G_MID}` }} />
                </div>
              </div>
              <div className="text-center">
                <p style={{ color: G_DIM, fontFamily: SERIF, fontSize: "0.8rem", letterSpacing: "0.4em" }}>
                  天机推演中
                </p>
                <p style={{ color: "rgba(200,168,75,0.3)", fontSize: "0.68rem", marginTop: "0.25rem", letterSpacing: "0.2em" }}>
                  天干地支 · 五行流转
                </p>
              </div>
            </div>
          )}

          {/* 报告内容 */}
          {analyzeMutation.data && (
            <div>
              {/* 装饰标题区 */}
              <div
                className="flex flex-col items-center gap-3 py-6"
                style={{
                  borderBottom: `1px solid ${G_FAINT}`,
                  background: "linear-gradient(180deg, rgba(200,168,75,0.06) 0%, rgba(200,168,75,0.01) 100%)",
                  position: "relative",
                  overflow: "hidden",
                }}
              >
                {/* 背景装饰圆 */}
                <div style={{
                  position: "absolute",
                  top: "50%",
                  left: "50%",
                  transform: "translate(-50%, -50%)",
                  width: 120,
                  height: 120,
                  borderRadius: "50%",
                  background: "radial-gradient(circle, rgba(200,168,75,0.06) 0%, transparent 70%)",
                  pointerEvents: "none",
                }} />
                <BaguaDecor size={40} opacity={0.6} />
                <div className="flex flex-col items-center gap-1">
                  <p style={{ color: "rgba(240,208,128,0.85)", fontFamily: SERIF, fontSize: "0.68rem", letterSpacing: "0.6em", fontWeight: 600 }}>
                    命 理 解 读 报 告
                  </p>
                  <p style={{ color: "rgba(200,168,75,0.35)", fontFamily: SERIF, fontSize: "0.55rem", letterSpacing: "0.3em" }}>
                    AI · 天干地支 · 五行八卦
                  </p>
                </div>
                <GoldDivider />
                {/* 报告概览：节数统计 */}
                <div className="flex items-center gap-3">
                  {(sections || []).slice(0, 6).map((sec, i) => (
                    <div
                      key={i}
                      className="flex flex-col items-center gap-0.5 cursor-pointer transition-opacity hover:opacity-100"
                      style={{ opacity: openSections.has(i) ? 1 : 0.4 }}
                      onClick={() => toggleSection(i)}
                    >
                      <span style={{ color: openSections.has(i) ? G_MID : "rgba(200,168,75,0.4)", transition: "color 0.2s" }}>
                        {getSectionIcon(sec.title)}
                      </span>
                      <span style={{ fontSize: "0.5rem", color: "rgba(200,168,75,0.4)", fontFamily: SERIF, letterSpacing: "0.05em" }}>
                        {sec.title.slice(0, 2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* 分节折叠列表 */}
              <div>
                {(sections || []).map((sec, idx) => (
                  <SectionCard
                    key={idx}
                    index={idx}
                    title={sec.title}
                    content={sec.content}
                    isOpen={openSections.has(idx)}
                    onToggle={() => toggleSection(idx)}
                    G_MID={G_MID}
                    G_DIM={G_DIM}
                    G_FAINT={G_FAINT}
                    G_GHOST={G_GHOST}
                    SERIF={SERIF}
                    isLast={idx === (sections || []).length - 1}
                  />
                ))}
              </div>
              {/* 底部装饰 */}
              <div
                className="flex flex-col items-center gap-2 py-4"
                style={{
                  borderTop: `1px solid ${G_FAINT}`,
                  background: "linear-gradient(0deg, rgba(200,168,75,0.03) 0%, transparent 100%)",
                }}
              >
                <GoldDivider />
                <p style={{ color: "rgba(200,168,75,0.28)", fontSize: "0.6rem", letterSpacing: "0.3em", fontFamily: SERIF }}>
                  以上解读仅供参考 · 不构成任何决策依据
                </p>
              </div>
            </div>
          )}

          {/* 错误状态 */}
          {analyzeMutation.isError && (
            <div className="flex flex-col items-center gap-3 py-8">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="rgba(248,113,113,0.5)" strokeWidth="1.5">
                <circle cx="12" cy="12" r="10"/>
                <line x1="12" y1="8" x2="12" y2="12"/>
                <line x1="12" y1="16" x2="12.01" y2="16"/>
              </svg>
              <p style={{ color: "rgba(248,113,113,0.6)", fontSize: "0.78rem", letterSpacing: "0.1em" }}>解读失败，请重试</p>
              <button
                type="button"
                onClick={() => analyzeMutation.mutate({ type, resultData })}
                className="px-5 py-1.5 text-xs transition-all active:scale-95"
                style={{
                  border: `1px solid rgba(200,168,75,0.25)`,
                  color: G_DIM,
                  fontFamily: SERIF,
                  letterSpacing: "0.15em",
                  background: G_GHOST,
                }}
              >
                重新解读
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
// ── 单人结果页 ────────────────────────────────────────────────────────────────
export function SingleBaziResultView({ result, onBack, onStartDouble }: SingleProps) {
  const [unlocked, setUnlocked] = useState(false);
  const captureRef = useRef<HTMLDivElement>(null);
  const dailyFortune = useMemo(() => calcDailyFortune(result), [result]);
  return (
    <div className="flex flex-col gap-4 animate-fade-in-up">
      {/* 顶部操作栏 */}
      <div className="flex items-center justify-between">
        <button type="button" onClick={onBack}
          className="flex items-center gap-1.5 text-sm transition-opacity hover:opacity-80 active:scale-95"
          style={{ color: GOLD_DIM }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6"/>
          </svg>
          重新排盘
        </button>
        {onStartDouble && (
          <button type="button" onClick={onStartDouble}
            className="flex items-center gap-1.5 text-xs transition-opacity hover:opacity-80 active:scale-95 px-3 py-1.5 rounded-full"
            style={{ color: GOLD, border: "1px solid rgba(200,168,75,0.35)", background: "rgba(200,168,75,0.06)" }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
              <circle cx="9" cy="7" r="4"/>
              <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
              <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
            </svg>
            与TA合盘
          </button>
        )}
      </div>
      {/* 已解锁：展示完整命盘 */}
      {unlocked ? (
        <div ref={captureRef}>
          <SingleResultBody result={result} />
        </div>
      ) : (
        <>
          {/* 免费展示前三项：命盘表格 + 命局分析 + 五行分析 */}
          <SingleResultBodyPreview result={result} />
          {/* 计费墙 */}
          <PaywallOverlay
            onUnlock={() => setUnlocked(true)}
            onStartDouble={onStartDouble}
            result={result}
          />
        </>
      )}
      {/* 今日运势——免费展示，无需解锁 */}
      <DailyFortuneCard fortune={dailyFortune} />
      {/* AI 深度解读——免费展示，无需解锁 */}
      <AIAnalysisPanel
        resultData={result as unknown as Record<string, unknown>}
        type="single"
      />
      {/* 已解锁后底部按钮区 */}
      {unlocked && (
        <div className="flex flex-col gap-3 pt-2">
          {onStartDouble && (
            <button
              type="button"
              onClick={onStartDouble}
              className="w-full py-3 rounded-sm text-sm font-bold tracking-widest transition-all active:scale-95 flex items-center justify-center gap-2"
              style={{
                background: "linear-gradient(135deg, #c8a84b 0%, #f0d080 50%, #c8a84b 100%)",
                color: "#0e0c09",
                fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif",
                letterSpacing: "0.18em",
                boxShadow: "0 0 18px rgba(200,168,75,0.25)",
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                <circle cx="9" cy="7" r="4"/>
                <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
                <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
              </svg>
              与TA合盘
            </button>
          )}
          <button
            type="button"
            onClick={onBack}
            className="w-full py-2.5 rounded-sm text-sm tracking-widest transition-all active:scale-95"
            style={{
              background: "transparent",
              color: GOLD_DIM,
              border: `1px solid rgba(200,168,75,0.25)`,
              fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif",
              letterSpacing: "0.12em",
            }}
          >
            重新排盘
          </button>
          <button
            type="button"
            onClick={() => captureRef.current && saveAsImage(captureRef.current, `命盘_${result.name}.png`)}
            className="w-full py-2.5 rounded-sm text-sm tracking-widest transition-all active:scale-95 flex items-center justify-center gap-2"
            style={{
              background: "transparent",
              color: "rgba(200,168,75,0.4)",
              border: `1px solid rgba(200,168,75,0.12)`,
              fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif",
              letterSpacing: "0.12em",
            }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
            </svg>
            保存命盘图片
          </button>
        </div>
      )}
      <div className="h-4" />
    </div>
  );
}

// ── 双人合盘结果页 ────────────────────────────────────────────────────────────
export function DoubleBaziResultView({ result, onBack }: DoubleProps) {
  const [unlocked, setUnlocked] = useState(false);
  const captureRef = useRef<HTMLDivElement>(null);
  const scoreColor = result.score >= 85 ? '#4ade80' : result.score >= 70 ? GOLD : '#f87171';

  return (
    <div className="flex flex-col gap-4 animate-fade-in-up">
      {/* 顶部重新排盘 */}
      <button type="button" onClick={onBack}
        className="flex items-center gap-1.5 text-sm transition-opacity hover:opacity-80 active:scale-95"
        style={{ color: GOLD_DIM }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 18 9 12 15 6"/>
        </svg>
        重新排盘
      </button>
      {/* 合盘综合评分 — 始终展示 */}
      <div className="rounded-sm px-5 py-5 text-center" style={{ background: CARD_BG, border: `1px solid ${CARD_BORDER}` }}>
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
      {/* 评分维度明细 — 始终展示 */}
      <InfoCard title="合盘评分维度" icon={
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 20V10"/><path d="M12 20V4"/><path d="M6 20v-6"/>
        </svg>
      }>
        <ScoreDetailsPanel details={result.scoreDetails} />
      </InfoCard>
      {/* 五行互补对比 — 始终展示 */}
      <InfoCard title="五行对比分析" icon={
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
        </svg>
      }>
        {/* 双人雷达图叠加 */}
        <div className="flex flex-col items-center gap-2 mb-3">
          <WuXingRadar
            data1={result.person1.wuXing as unknown as Record<string, number>}
            data2={result.person2.wuXing as unknown as Record<string, number>}
            name1={result.person1.name}
            name2={result.person2.name}
          />
          <div className="flex gap-4 text-[10px]">
            <div className="flex items-center gap-1">
              <div className="w-3 h-0.5 rounded" style={{ background: 'rgba(200,168,75,0.85)' }} />
              <span style={{ color: GOLD_DIM }}>{result.person1.name}</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-0.5 rounded" style={{ background: 'rgba(96,165,250,0.7)' }} />
              <span style={{ color: 'rgba(96,165,250,0.7)' }}>{result.person2.name}</span>
            </div>
          </div>
        </div>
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
      </InfoCard>
      {/* AI 深度解读——免费展示 */}
      <AIAnalysisPanel
        resultData={result as unknown as Record<string, unknown>}
        type="couple"
      />
      {/* 两人命盘 — 计费墙控制 */}
      {unlocked ? (
        <>
          <div ref={captureRef}>
            <div className="rounded-sm px-4 py-3" style={{ background: CARD_BG, border: `1px solid ${CARD_BORDER}` }}>
              <p className="text-sm mb-3" style={{ color: GOLD_DIM }}>
                {result.person1.name} 的命盘
              </p>
              <SingleResultBody result={result.person1} compact />
            </div>
            <div className="rounded-sm px-4 py-3 mt-4" style={{ background: CARD_BG, border: `1px solid ${CARD_BORDER}` }}>
              <p className="text-sm mb-3" style={{ color: GOLD_DIM }}>
                {result.person2.name} 的命盘
              </p>
              <SingleResultBody result={result.person2} compact />
            </div>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="w-full py-2.5 rounded-sm text-sm tracking-widest transition-all active:scale-95"
            style={{
              background: "transparent",
              color: GOLD_DIM,
              border: `1px solid rgba(200,168,75,0.25)`,
              fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif",
              letterSpacing: "0.12em",
            }}
          >
            重新排盘
          </button>
          <button
            type="button"
            onClick={() => captureRef.current && saveAsImage(captureRef.current, `合盘_${result.person1.name}×${result.person2.name}.png`)}
            className="w-full py-2.5 rounded-sm text-sm tracking-widest transition-all active:scale-95 flex items-center justify-center gap-2"
            style={{
              background: "transparent",
              color: "rgba(200,168,75,0.4)",
              border: `1px solid rgba(200,168,75,0.12)`,
              fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif",
              letterSpacing: "0.12em",
            }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
            </svg>
            保存合盘图片
          </button>
        </>
      ) : (
        /* 合盘计费墙 */
        <div className="relative overflow-hidden rounded-sm" style={{ marginTop: -8 }}>
          {/* 遮挡层 */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              zIndex: 10,
              background: "linear-gradient(to bottom, transparent 0%, rgba(14,12,9,0.75) 20%, rgba(14,12,9,0.97) 50%, #0e0c09 100%)",
              backdropFilter: "blur(2px)",
              WebkitBackdropFilter: "blur(2px)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "flex-end",
              paddingBottom: 28,
              paddingLeft: 20,
              paddingRight: 20,
            }}
          >
            <div className="mb-3" style={{ opacity: 0.9 }}>
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#c8a84b" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
              </svg>
            </div>
            <p className="text-base font-bold mb-1 text-center" style={{ color: GOLD, fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif", letterSpacing: "0.12em" }}>
              深度合盘待解锁
            </p>
            <p className="text-xs text-center mb-5" style={{ color: "rgba(200,168,75,0.5)", lineHeight: 1.7 }}>
              两人完整命盘对照、大运交叉分析<br />属于深度合盘内容，解锁后可查看
            </p>
            <button
              type="button"
              onClick={() => setUnlocked(true)}
              className="w-full py-3 rounded-sm text-sm font-bold tracking-widest transition-all active:scale-95"
              style={{
                background: "linear-gradient(135deg, #c8a84b 0%, #f0d080 50%, #c8a84b 100%)",
                color: "#0e0c09",
                fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif",
                letterSpacing: "0.18em",
                boxShadow: "0 0 18px rgba(200,168,75,0.35)",
              }}
            >
              解锁完整合盘 · 免费体验
            </button>
          </div>
          {/* 被遮挡的预览内容（模糊） */}
          <div style={{ filter: "blur(3px)", pointerEvents: "none", userSelect: "none" }}>
            <div className="flex flex-col gap-4">
              <div className="rounded-sm px-4 py-3" style={{ background: CARD_BG, border: `1px solid ${CARD_BORDER}` }}>
                <p className="text-sm mb-3" style={{ color: GOLD_DIM }}>{result.person1.name} 的命盘</p>
                <div className="flex gap-2 justify-around pt-2">
                  {[result.person1.year, result.person1.month, result.person1.day, result.person1.hour].map((p, i) => (
                    <div key={i} className="flex flex-col items-center gap-1 flex-1">
                      <div className="w-9 h-9 rounded flex items-center justify-center text-base font-bold"
                        style={{ background: "rgba(200,168,75,0.1)", color: GOLD }}>
                        {p.gan}
                      </div>
                      <div className="w-9 h-9 rounded flex items-center justify-center text-base font-bold"
                        style={{ background: "rgba(255,255,255,0.04)", color: "#c8a84b" }}>
                        {p.zhi}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-sm px-4 py-3" style={{ background: CARD_BG, border: `1px solid ${CARD_BORDER}` }}>
                <p className="text-sm mb-3" style={{ color: GOLD_DIM }}>{result.person2.name} 的命盘</p>
                <div className="flex gap-2 justify-around pt-2">
                  {[result.person2.year, result.person2.month, result.person2.day, result.person2.hour].map((p, i) => (
                    <div key={i} className="flex flex-col items-center gap-1 flex-1">
                      <div className="w-9 h-9 rounded flex items-center justify-center text-base font-bold"
                        style={{ background: "rgba(200,168,75,0.1)", color: GOLD }}>
                        {p.gan}
                      </div>
                      <div className="w-9 h-9 rounded flex items-center justify-center text-base font-bold"
                        style={{ background: "rgba(255,255,255,0.04)", color: "#c8a84b" }}>
                        {p.zhi}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      <div className="h-4" />
    </div>
  );
}
// ── 默认导出（向后兼容） ──────────────────────────────────────────────────────
export default SingleBaziResultView;
