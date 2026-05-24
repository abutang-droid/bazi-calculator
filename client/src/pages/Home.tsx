/*
 * 八字排盘 — 主页面 v3
 * Design Philosophy: 单一画布 — 背景图随内容自然延伸，表单区域用金色细线边框
 * 嵌入背景画面，无任何毛玻璃/浮层/卡片感，整体如同一幅可交互的水墨长卷
 *
 * 关键实现：
 * - background-attachment: scroll（非 fixed），背景随页面滚动
 * - 表单区域：透明背景 + 金色细线边框，不遮挡背景
 * - 输入控件：极简下划线 or 细线边框，融入背景
 * - 无 backdrop-filter / blur / 半透明黑色遮罩
 */

import { useState, useEffect } from "react";
import { toast } from "sonner";
import {
  loadLunarLib, isLunarLoaded,
  calcSingleBazi, calcDoubleBazi,
  type SingleBaziResult, type DoubleBaziResult,
} from "@/lib/bazi";
import { SingleBaziResultView, DoubleBaziResultView } from "@/components/BaziResult";
import { WheelPicker, ListPicker } from "@/components/WheelPicker";

// ─── 数据 ─────────────────────────────────────────────────────────────────────
const YEARS = Array.from({ length: 120 }, (_, i) => String(2024 - i));
const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"));
const DAYS = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, "0"));
const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

const PROVINCES = [
  "北京市", "天津市", "上海市", "重庆市",
  "河北省", "山西省", "辽宁省", "吉林省", "黑龙江省",
  "江苏省", "浙江省", "安徽省", "福建省", "江西省", "山东省",
  "河南省", "湖北省", "湖南省", "广东省", "海南省",
  "四川省", "贵州省", "云南省", "陕西省", "甘肃省",
  "青海省", "内蒙古自治区", "广西壮族自治区", "西藏自治区",
  "宁夏回族自治区", "新疆维吾尔自治区",
  "香港特别行政区", "澳门特别行政区", "台湾省",
];

// ─── 类型 ─────────────────────────────────────────────────────────────────────
interface PersonForm {
  name: string;
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  gender: "male" | "female" | "";
  calendar: "solar" | "lunar";
  birthplace: string;
}

const emptyForm = (): PersonForm => ({
  name: "", year: "1990", month: "01", day: "01", hour: "08", minute: "00",
  gender: "", calendar: "solar", birthplace: "",
});

type ViewState = "form" | "loading" | "result";
type ResultData =
  | { type: "single"; data: SingleBaziResult }
  | { type: "double"; data: DoubleBaziResult };

// ─── 样式常量 ─────────────────────────────────────────────────────────────────
const GOLD = "#f0d080";
const GOLD_MID = "#c8a84b";
const GOLD_DIM = "rgba(200,168,75,0.65)";
const GOLD_FAINT = "rgba(200,168,75,0.3)";
const GOLD_GHOST = "rgba(200,168,75,0.15)";
const SERIF = "'ZCOOL XiaoWei','Noto Serif SC',serif";

// ─── 金色细线分隔 ─────────────────────────────────────────────────────────────
function GoldRule() {
  return (
    <div className="flex items-center gap-2 my-3">
      <div className="flex-1 h-px" style={{ background: `linear-gradient(to right, transparent, ${GOLD_FAINT})` }} />
      <div className="w-1 h-1 rounded-full" style={{ background: GOLD_MID, opacity: 0.5 }} />
      <div className="flex-1 h-px" style={{ background: `linear-gradient(to left, transparent, ${GOLD_FAINT})` }} />
    </div>
  );
}

// ─── 区块标签 ─────────────────────────────────────────────────────────────────
function FieldLabel({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 mb-2.5">
      <span style={{ color: GOLD_DIM }}>{icon}</span>
      <span className="text-xs tracking-widest" style={{ color: GOLD_DIM, fontFamily: SERIF }}>
        {children}
      </span>
    </div>
  );
}

// ─── 图标 ─────────────────────────────────────────────────────────────────────
const IconUser = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
  </svg>
);
const IconCal = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
  </svg>
);
const IconGender = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="8"/><line x1="12" y1="16" x2="12" y2="22"/><line x1="2" y1="12" x2="8" y2="12"/><line x1="16" y1="12" x2="22" y2="12"/>
  </svg>
);
const IconClock = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
  </svg>
);
const IconPin = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
  </svg>
);

// ─── 单人表单 ─────────────────────────────────────────────────────────────────
function PersonFormPanel({ form, onChange }: {
  form: PersonForm;
  onChange: (patch: Partial<PersonForm>) => void;
}) {
  return (
    <div className="flex flex-col gap-5">

      {/* 姓名 */}
      <div>
        <FieldLabel icon={<IconUser />}>姓名</FieldLabel>
        <input
          type="text"
          value={form.name}
          onChange={(e) => onChange({ name: e.target.value })}
          placeholder="请输入姓名"
          className="w-full bg-transparent text-base pb-2 outline-none placeholder:opacity-40"
          style={{
            borderBottom: `1px solid ${GOLD_FAINT}`,
            color: GOLD,
            caretColor: GOLD_MID,
            fontFamily: SERIF,
          }}
        />
      </div>

      <GoldRule />

      {/* 出生日期与时间 */}
      <div>
        <FieldLabel icon={<IconCal />}>出生日期与时间</FieldLabel>
        <div className="flex gap-1">
          <WheelPicker label="年" options={YEARS} value={form.year} onChange={(v) => onChange({ year: v })} />
          <WheelPicker label="月" options={MONTHS} value={form.month} onChange={(v) => onChange({ month: v })} />
          <WheelPicker label="日" options={DAYS} value={form.day} onChange={(v) => onChange({ day: v })} />
          <WheelPicker label="时" options={HOURS} value={form.hour} onChange={(v) => onChange({ hour: v })} />
          <WheelPicker label="分" options={MINUTES} value={form.minute} onChange={(v) => onChange({ minute: v })} />
        </div>
      </div>

      <GoldRule />

      {/* 性别 */}
      <div>
        <FieldLabel icon={<IconGender />}>性别</FieldLabel>
        <div className="flex gap-3">
          {(["male", "female"] as const).map((g) => (
            <button key={g} type="button" onClick={() => onChange({ gender: g })}
              className="flex-1 py-2 text-sm rounded transition-all duration-200 flex items-center justify-center gap-2"
              style={{
                background: form.gender === g ? GOLD_GHOST : "transparent",
                border: `1px solid ${form.gender === g ? GOLD_MID : GOLD_FAINT}`,
                color: form.gender === g ? GOLD : GOLD_DIM,
                fontFamily: SERIF,
              }}>
              {g === "male" ? (
                <><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="10" cy="14" r="5"/><line x1="21" y1="3" x2="15" y2="9"/><polyline points="15 3 21 3 21 9"/></svg>男</>
              ) : (
                <><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="5"/><line x1="12" y1="13" x2="12" y2="21"/><line x1="9" y1="18" x2="15" y2="18"/></svg>女</>
              )}
            </button>
          ))}
        </div>
      </div>

      <GoldRule />

      {/* 历法类型 */}
      <div>
        <FieldLabel icon={<IconClock />}>历法类型</FieldLabel>
        <div className="flex gap-3">
          {(["solar", "lunar"] as const).map((c) => (
            <button key={c} type="button" onClick={() => onChange({ calendar: c })}
              className="flex-1 py-2 text-sm rounded transition-all duration-200"
              style={{
                background: form.calendar === c ? GOLD_GHOST : "transparent",
                border: `1px solid ${form.calendar === c ? GOLD_MID : GOLD_FAINT}`,
                color: form.calendar === c ? GOLD : GOLD_DIM,
                fontFamily: SERIF,
              }}>
              {c === "solar" ? "公历" : "农历"}
            </button>
          ))}
        </div>
      </div>

      <GoldRule />

      {/* 出生地 */}
      <div>
        <FieldLabel icon={<IconPin />}>出生地</FieldLabel>
        <ListPicker
          options={PROVINCES}
          value={form.birthplace}
          onChange={(v) => onChange({ birthplace: v })}
          placeholder="请选择出生省份"
        />
      </div>

    </div>
  );
}

// ─── 加载动画 ─────────────────────────────────────────────────────────────────
function LoadingView() {
  return (
    <div className="flex flex-col items-center justify-center py-32 gap-6">
      <div className="relative w-20 h-20">
        <svg width="80" height="80" viewBox="0 0 100 100" fill="none"
          className="animate-spin" style={{ animationDuration: "3s" }}>
          <circle cx="50" cy="50" r="46" stroke={GOLD_FAINT} strokeWidth="1.5"/>
          <path d="M50 4 A46 46 0 0 1 50 96 A23 23 0 0 1 50 50 A23 23 0 0 0 50 4Z" fill={GOLD_GHOST}/>
          <circle cx="50" cy="27" r="11.5" fill={GOLD_GHOST} stroke={GOLD_FAINT} strokeWidth="1"/>
          <circle cx="50" cy="73" r="11.5" fill="rgba(200,168,75,0.04)" stroke={GOLD_FAINT} strokeWidth="1"/>
          <circle cx="50" cy="27" r="4" fill="rgba(200,168,75,0.6)"/>
          <circle cx="50" cy="73" r="4" fill="rgba(200,168,75,0.2)"/>
          {[0,45,90,135,180,225,270,315].map((deg, i) => (
            <g key={i} transform={`rotate(${deg} 50 50)`}>
              <line x1="50" y1="2" x2="50" y2="10" stroke={GOLD_DIM} strokeWidth="2" strokeLinecap="round"/>
            </g>
          ))}
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-3 h-3 rounded-full" style={{ background: "rgba(200,168,75,0.8)", boxShadow: `0 0 12px ${GOLD_MID}` }} />
        </div>
      </div>
      <div className="text-center">
        <p className="text-sm tracking-[0.3em]" style={{ color: GOLD_MID, fontFamily: SERIF }}>正在推演命盘</p>
        <p className="text-xs mt-1" style={{ color: GOLD_FAINT }}>天干地支 · 五行流转</p>
      </div>
    </div>
  );
}

// ─── 太极图标 ─────────────────────────────────────────────────────────────────
function TaijiIcon({ size = 52 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      <circle cx="50" cy="50" r="46" stroke={GOLD_DIM} strokeWidth="1.5"/>
      <path d="M50 4 A46 46 0 0 1 50 96 A23 23 0 0 1 50 50 A23 23 0 0 0 50 4Z" fill={GOLD_GHOST}/>
      <circle cx="50" cy="27" r="11.5" fill={GOLD_GHOST} stroke={GOLD_FAINT} strokeWidth="1"/>
      <circle cx="50" cy="73" r="11.5" fill="rgba(200,168,75,0.05)" stroke={GOLD_FAINT} strokeWidth="1"/>
      <circle cx="50" cy="27" r="4" fill="rgba(200,168,75,0.7)"/>
      <circle cx="50" cy="73" r="4" fill="rgba(200,168,75,0.2)"/>
      {[0,45,90,135,180,225,270,315].map((deg, i) => (
        <g key={i} transform={`rotate(${deg} 50 50)`}>
          <line x1="50" y1="2" x2="50" y2="10" stroke={GOLD_DIM} strokeWidth="2" strokeLinecap="round"/>
        </g>
      ))}
    </svg>
  );
}

// ─── 主组件 ───────────────────────────────────────────────────────────────────
export default function Home() {
  const [mode, setMode] = useState<"single" | "couple">("single");
  const [activePerson, setActivePerson] = useState<0 | 1>(0);
  const [forms, setForms] = useState<[PersonForm, PersonForm]>([emptyForm(), emptyForm()]);
  const [view, setView] = useState<ViewState>("form");
  const [result, setResult] = useState<ResultData | null>(null);
  const [lunarReady, setLunarReady] = useState(isLunarLoaded());

  useEffect(() => {
    if (!isLunarLoaded()) {
      loadLunarLib().then((ok) => setLunarReady(ok));
    }
  }, []);

  const updateForm = (idx: 0 | 1, patch: Partial<PersonForm>) => {
    setForms((prev) => {
      const next = [...prev] as [PersonForm, PersonForm];
      next[idx] = { ...next[idx], ...patch };
      return next;
    });
  };

  const handleSubmit = () => {
    if (!lunarReady) {
      toast.error("核心库尚未加载，请稍后再试", {
        style: { background: "#1a0e00", color: GOLD, border: `1px solid ${GOLD_FAINT}` },
      });
      return;
    }
    const f0 = forms[0];
    if (!f0.name || !f0.gender) {
      toast.error("请填写完整的姓名和性别", {
        style: { background: "#1a0e00", color: GOLD, border: `1px solid ${GOLD_FAINT}` },
      });
      return;
    }
    if (mode === "couple" && (!forms[1].name || !forms[1].gender)) {
      toast.error("请填写第二位的姓名和性别", {
        style: { background: "#1a0e00", color: GOLD, border: `1px solid ${GOLD_FAINT}` },
      });
      return;
    }

    setView("loading");
    window.scrollTo({ top: 0, behavior: "smooth" });

    setTimeout(() => {
      try {
        const toInput = (f: PersonForm) => ({
          name: f.name,
          gender: f.gender as "male" | "female",
          year: parseInt(f.year),
          month: parseInt(f.month),
          day: parseInt(f.day),
          hour: parseInt(f.hour),
          minute: parseInt(f.minute),
          calendar: f.calendar === "solar" ? ("gregorian" as const) : ("lunar" as const),
          birthplace: f.birthplace,
        });

        if (mode === "single") {
          setResult({ type: "single", data: calcSingleBazi(toInput(f0)) });
        } else {
          setResult({ type: "double", data: calcDoubleBazi(toInput(f0), toInput(forms[1])) });
        }
        setView("result");
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch (err) {
        console.error(err);
        toast.error("排盘计算出错，请检查输入信息", {
          style: { background: "#1a0e00", color: GOLD, border: `1px solid ${GOLD_FAINT}` },
        });
        setView("form");
      }
    }, 1800);
  };

  const handleBack = () => {
    setView("form");
    setResult(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    /*
     * 整个页面是一张竖向画布：
     * - 背景图铺满，随内容自然向下延伸（background-size: cover + background-attachment: scroll）
     * - 内容区直接叠在背景上，无任何独立浮层
     * - 深色渐变遮罩仅用于提升文字可读性，不产生"卡片"感
     */
    <div
      className="min-h-screen w-full relative"
      style={{
        backgroundImage: `url(/manus-storage/bazi_bg_9a2b37a9.png)`,
        backgroundSize: "cover",
        backgroundPosition: "center top",
        backgroundRepeat: "repeat-y",
        backgroundColor: "#0d0c08",
      }}
    >
      {/* 全局渐变遮罩：仅加深，不产生浮层感 */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: "linear-gradient(to bottom, rgba(10,8,4,0.45) 0%, rgba(10,8,4,0.6) 35%, rgba(10,8,4,0.72) 65%, rgba(10,8,4,0.82) 100%)",
        }}
      />

      {/* 内容区 */}
      <div className="relative z-10 w-full max-w-[420px] mx-auto px-6 pb-16">

        {/* ── 标题区 ── */}
        <div className="flex flex-col items-center pt-12 pb-6">
          <TaijiIcon size={52} />
          <h1
            className="mt-4 text-5xl font-black tracking-[0.18em]"
            style={{ color: GOLD, fontFamily: SERIF, textShadow: `0 2px 20px rgba(200,168,75,0.3)` }}
          >
            八字排盘
          </h1>
          <p className="mt-2 text-xs tracking-[0.5em]" style={{ color: GOLD_FAINT, fontFamily: SERIF }}>
            命理 · 玄机
          </p>

          {/* 金色横线 */}
          <div className="mt-5 w-full flex items-center gap-3">
            <div className="flex-1 h-px" style={{ background: `linear-gradient(to right, transparent, ${GOLD_FAINT})` }} />
            <span className="text-[10px] tracking-widest" style={{ color: GOLD_FAINT, fontFamily: SERIF }}>天干地支</span>
            <div className="flex-1 h-px" style={{ background: `linear-gradient(to left, transparent, ${GOLD_FAINT})` }} />
          </div>
        </div>

        {/* ── 加载 ── */}
        {view === "loading" && <LoadingView />}

        {/* ── 结果 ── */}
        {view === "result" && result && (
          result.type === "single"
            ? <SingleBaziResultView result={result.data} onBack={handleBack} />
            : <DoubleBaziResultView result={result.data} onBack={handleBack} />
        )}

        {/* ── 表单 ── */}
        {view === "form" && (
          <div className="flex flex-col gap-0">

            {/* 双人合盘 Tab */}
            {mode === "couple" && (
              <div className="flex mb-6" style={{ borderBottom: `1px solid ${GOLD_FAINT}` }}>
                {(["第一位（TA）", "第二位（TA）"] as const).map((label, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActivePerson(idx as 0 | 1)}
                    className="flex-1 py-2.5 text-xs transition-all duration-200"
                    style={{
                      color: activePerson === idx ? GOLD : GOLD_FAINT,
                      borderBottom: `2px solid ${activePerson === idx ? GOLD_MID : "transparent"}`,
                      marginBottom: "-1px",
                      fontFamily: SERIF,
                      letterSpacing: "0.1em",
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {/* 表单内容：直接在背景上，用金色细线边框框定区域 */}
            <div
              className="rounded-sm px-5 py-6"
              style={{
                border: `1px solid ${GOLD_FAINT}`,
                /* 极薄的深色底，让文字可读，但不产生浮层感 */
                background: "rgba(8,6,2,0.55)",
              }}
            >
              {/* 顶部装饰角线 */}
              <div className="relative mb-5">
                <div className="absolute -top-6 -left-5 w-4 h-4" style={{ borderTop: `1px solid ${GOLD_MID}`, borderLeft: `1px solid ${GOLD_MID}` }} />
                <div className="absolute -top-6 -right-5 w-4 h-4" style={{ borderTop: `1px solid ${GOLD_MID}`, borderRight: `1px solid ${GOLD_MID}` }} />
              </div>

              <PersonFormPanel
                form={forms[mode === "single" ? 0 : activePerson]}
                onChange={(patch) => updateForm(mode === "single" ? 0 : activePerson, patch)}
              />

              {/* 底部装饰角线 */}
              <div className="relative mt-5">
                <div className="absolute -bottom-6 -left-5 w-4 h-4" style={{ borderBottom: `1px solid ${GOLD_MID}`, borderLeft: `1px solid ${GOLD_MID}` }} />
                <div className="absolute -bottom-6 -right-5 w-4 h-4" style={{ borderBottom: `1px solid ${GOLD_MID}`, borderRight: `1px solid ${GOLD_MID}` }} />
              </div>
            </div>

            {/* 模式切换 */}
            <div className="flex gap-3 mt-8">
              {(["single", "couple"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => { setMode(m); setActivePerson(0); }}
                  className="flex-1 py-2 text-xs rounded-sm transition-all duration-200 flex items-center justify-center gap-1.5"
                  style={{
                    background: mode === m ? GOLD_GHOST : "transparent",
                    border: `1px solid ${mode === m ? GOLD_MID : GOLD_FAINT}`,
                    color: mode === m ? GOLD : GOLD_FAINT,
                    fontFamily: SERIF,
                    letterSpacing: "0.1em",
                  }}
                >
                  {m === "single" ? (
                    <><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>单人排盘</>
                  ) : (
                    <><svg width="13" height="11" viewBox="0 0 28 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/><path d="M27 21v-2a4 4 0 0 0-3-3.87"/><path d="M18 3.13a4 4 0 0 1 0 7.75"/></svg>双人合盘</>
                  )}
                </button>
              ))}
            </div>

            {/* 立即排盘按钮 */}
            <button
              type="button"
              onClick={handleSubmit}
              className="mt-4 w-full py-4 rounded-sm text-xl tracking-[0.35em] flex items-center justify-center gap-3 transition-all duration-200 active:scale-[0.97]"
              style={{
                background: "linear-gradient(135deg, #6b4f0e 0%, #b8922e 25%, #f0d080 50%, #b8922e 75%, #6b4f0e 100%)",
                color: "#1a0e00",
                fontWeight: 800,
                fontFamily: SERIF,
                boxShadow: `0 0 30px rgba(200,168,75,0.2), 0 4px 16px rgba(0,0,0,0.5)`,
                border: `1px solid ${GOLD_MID}`,
              }}
            >
              {/* 八卦图标 */}
              <svg width="24" height="24" viewBox="0 0 100 100" fill="none">
                <circle cx="50" cy="50" r="44" stroke="rgba(26,14,0,0.5)" strokeWidth="2"/>
                <path d="M50 6 A44 44 0 0 1 50 94 A22 22 0 0 1 50 50 A22 22 0 0 0 50 6Z" fill="rgba(26,14,0,0.3)"/>
                <circle cx="50" cy="28" r="11" fill="rgba(26,14,0,0.4)"/>
                <circle cx="50" cy="72" r="11" fill="rgba(26,14,0,0.15)"/>
                <circle cx="50" cy="28" r="4" fill="rgba(26,14,0,0.7)"/>
                <circle cx="50" cy="72" r="4" fill="rgba(26,14,0,0.3)"/>
                {[0,45,90,135,180,225,270,315].map((deg, i) => (
                  <g key={i} transform={`rotate(${deg} 50 50)`}>
                    <line x1="50" y1="2" x2="50" y2="10" stroke="rgba(26,14,0,0.5)" strokeWidth="2.5" strokeLinecap="round"/>
                  </g>
                ))}
              </svg>
              立即排盘
            </button>

            {/* 隐私提示 */}
            <div className="mt-5 flex items-start gap-2">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={GOLD_FAINT} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
              </svg>
              <p className="text-[11px] leading-relaxed" style={{ color: "rgba(200,168,75,0.3)" }}>
                您的信息仅用于八字排盘分析，不会存储或泄露给任何第三方。
              </p>
            </div>

          </div>
        )}

      </div>
    </div>
  );
}
