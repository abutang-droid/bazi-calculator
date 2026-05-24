/*
 * 八字排盘 — 主页面
 * Design: 沉浸式一体化 — 表单元素直接融入水墨背景，无浮层卡片
 * 输入控件采用极简下划线风格，与背景融为一体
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

// ─── 分隔线 ───────────────────────────────────────────────────────────────────

function GoldDivider() {
  return (
    <div className="flex items-center gap-3 my-1">
      <div className="flex-1 h-px" style={{ background: "linear-gradient(to right, transparent, rgba(200,168,75,0.4))" }} />
      <div className="w-1 h-1 rounded-full" style={{ background: "rgba(200,168,75,0.6)" }} />
      <div className="flex-1 h-px" style={{ background: "linear-gradient(to left, transparent, rgba(200,168,75,0.4))" }} />
    </div>
  );
}

// ─── 表单区块标题 ─────────────────────────────────────────────────────────────

function SectionLabel({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 mb-2">
      <span style={{ color: "rgba(200,168,75,0.7)" }}>{icon}</span>
      <span className="text-xs tracking-widest" style={{ color: "rgba(200,168,75,0.7)", fontFamily: "'Noto Serif SC',serif" }}>
        {children}
      </span>
    </div>
  );
}

// ─── 单人表单 ─────────────────────────────────────────────────────────────────

function PersonFormPanel({ form, onChange }: {
  form: PersonForm;
  onChange: (patch: Partial<PersonForm>) => void;
}) {
  return (
    <div className="flex flex-col gap-6">

      {/* 姓名 */}
      <div>
        <SectionLabel icon={
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
          </svg>
        }>姓名</SectionLabel>
        <input
          type="text"
          value={form.name}
          onChange={(e) => onChange({ name: e.target.value })}
          placeholder="请输入姓名"
          className="w-full bg-transparent text-base pb-1.5 outline-none"
          style={{
            borderBottom: "1px solid rgba(200,168,75,0.45)",
            color: "rgba(240,208,128,0.95)",
            caretColor: "#c8a84b",
            fontFamily: "'Noto Serif SC',serif",
          }}
        />
      </div>

      <GoldDivider />

      {/* 出生日期与时间 */}
      <div>
        <SectionLabel icon={
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
          </svg>
        }>出生日期与时间</SectionLabel>
        <div className="flex gap-1.5">
          <WheelPicker label="年" options={YEARS} value={form.year} onChange={(v) => onChange({ year: v })} />
          <WheelPicker label="月" options={MONTHS} value={form.month} onChange={(v) => onChange({ month: v })} />
          <WheelPicker label="日" options={DAYS} value={form.day} onChange={(v) => onChange({ day: v })} />
          <WheelPicker label="时" options={HOURS} value={form.hour} onChange={(v) => onChange({ hour: v })} />
          <WheelPicker label="分" options={MINUTES} value={form.minute} onChange={(v) => onChange({ minute: v })} />
        </div>
      </div>

      <GoldDivider />

      {/* 性别 */}
      <div>
        <SectionLabel icon={
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="8"/><line x1="12" y1="16" x2="12" y2="22"/><line x1="2" y1="12" x2="8" y2="12"/><line x1="16" y1="12" x2="22" y2="12"/>
          </svg>
        }>性别</SectionLabel>
        <div className="flex gap-3">
          {(["male", "female"] as const).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => onChange({ gender: g })}
              className="flex items-center gap-2 px-4 py-1.5 rounded-full text-sm transition-all duration-200"
              style={{
                background: form.gender === g ? "rgba(200,168,75,0.2)" : "transparent",
                border: `1px solid ${form.gender === g ? "rgba(200,168,75,0.7)" : "rgba(200,168,75,0.25)"}`,
                color: form.gender === g ? "#f0d080" : "rgba(200,168,75,0.45)",
                fontFamily: "'Noto Serif SC',serif",
              }}
            >
              {g === "male" ? (
                <>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="10" cy="14" r="5"/><line x1="21" y1="3" x2="15" y2="9"/><polyline points="15 3 21 3 21 9"/>
                  </svg>
                  男
                </>
              ) : (
                <>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="8" r="5"/><line x1="12" y1="13" x2="12" y2="21"/><line x1="9" y1="18" x2="15" y2="18"/>
                  </svg>
                  女
                </>
              )}
            </button>
          ))}
        </div>
      </div>

      <GoldDivider />

      {/* 历法类型 */}
      <div>
        <SectionLabel icon={
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
          </svg>
        }>历法类型</SectionLabel>
        <div className="flex gap-3">
          {(["solar", "lunar"] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onChange({ calendar: c })}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-full text-sm transition-all duration-200"
              style={{
                background: form.calendar === c ? "rgba(200,168,75,0.2)" : "transparent",
                border: `1px solid ${form.calendar === c ? "rgba(200,168,75,0.7)" : "rgba(200,168,75,0.25)"}`,
                color: form.calendar === c ? "#f0d080" : "rgba(200,168,75,0.45)",
                fontFamily: "'Noto Serif SC',serif",
              }}
            >
              {c === "solar" ? "公历" : "农历"}
            </button>
          ))}
        </div>
      </div>

      <GoldDivider />

      {/* 出生地 */}
      <div>
        <SectionLabel icon={
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
          </svg>
        }>出生地</SectionLabel>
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
    <div className="flex flex-col items-center justify-center py-24 gap-6 animate-fade-in">
      <div className="relative w-20 h-20">
        <svg width="80" height="80" viewBox="0 0 100 100" fill="none"
          className="animate-spin" style={{ animationDuration: "3s" }}>
          <circle cx="50" cy="50" r="46" stroke="rgba(200,168,75,0.3)" strokeWidth="1.5"/>
          <path d="M50 4 A46 46 0 0 1 50 96 A23 23 0 0 1 50 50 A23 23 0 0 0 50 4Z" fill="rgba(200,168,75,0.1)"/>
          <circle cx="50" cy="27" r="11.5" fill="rgba(200,168,75,0.15)" stroke="rgba(200,168,75,0.3)" strokeWidth="1"/>
          <circle cx="50" cy="73" r="11.5" fill="rgba(200,168,75,0.05)" stroke="rgba(200,168,75,0.2)" strokeWidth="1"/>
          <circle cx="50" cy="27" r="4" fill="rgba(200,168,75,0.5)"/>
          <circle cx="50" cy="73" r="4" fill="rgba(200,168,75,0.15)"/>
          {[0,45,90,135,180,225,270,315].map((deg, i) => (
            <g key={i} transform={`rotate(${deg} 50 50)`}>
              <line x1="50" y1="2" x2="50" y2="10" stroke="rgba(200,168,75,0.4)" strokeWidth="2" strokeLinecap="round"/>
            </g>
          ))}
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-3 h-3 rounded-full" style={{ background: "rgba(200,168,75,0.8)", boxShadow: "0 0 12px rgba(200,168,75,0.6)" }} />
        </div>
      </div>
      <div className="text-center">
        <p className="text-sm font-medium tracking-[0.25em]" style={{ color: "#c8a84b", fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif" }}>
          正在推演命盘
        </p>
        <p className="text-xs mt-1" style={{ color: "rgba(200,168,75,0.4)" }}>天干地支 · 五行流转</p>
      </div>
    </div>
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

  // 预加载 lunar-javascript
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
      toast.error("核心库尚未加载完成，请稍后再试", {
        style: { background: "#1a1208", color: "#f0d080", border: "1px solid rgba(200,168,75,0.4)" },
      });
      return;
    }

    const f0 = forms[0];
    if (!f0.name || !f0.gender) {
      toast.error("请填写完整的姓名和性别", {
        style: { background: "#1a1208", color: "#f0d080", border: "1px solid rgba(200,168,75,0.4)" },
      });
      return;
    }

    if (mode === "couple") {
      const f1 = forms[1];
      if (!f1.name || !f1.gender) {
        toast.error("请填写第二位的姓名和性别", {
          style: { background: "#1a1208", color: "#f0d080", border: "1px solid rgba(200,168,75,0.4)" },
        });
        return;
      }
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
          const r = calcSingleBazi(toInput(f0));
          setResult({ type: "single", data: r });
        } else {
          const r = calcDoubleBazi(toInput(f0), toInput(forms[1]));
          setResult({ type: "double", data: r });
        }

        setView("result");
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch (err) {
        console.error(err);
        toast.error("排盘计算出错，请检查输入信息", {
          style: { background: "#1a1208", color: "#f0d080", border: "1px solid rgba(200,168,75,0.4)" },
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
    <div
      className="min-h-screen w-full relative overflow-x-hidden"
      style={{
        backgroundImage: `url(/manus-storage/bazi_bg_97765ddb.png)`,
        backgroundSize: "cover",
        backgroundPosition: "center top",
        backgroundRepeat: "no-repeat",
        backgroundAttachment: "fixed",
      }}
    >
      {/* 轻薄遮罩，保留背景细节 */}
      <div className="absolute inset-0 pointer-events-none"
        style={{ background: "linear-gradient(to bottom, rgba(0,0,0,0.15) 0%, rgba(0,0,0,0.35) 40%, rgba(0,0,0,0.55) 100%)" }} />

      <div className="relative z-10 w-full max-w-[390px] mx-auto px-5 flex flex-col">

        {/* ── 标题区 ── */}
        <div className="flex flex-col items-center pt-10 pb-8 animate-fade-in-up">
          {/* 太极八卦图 */}
          <div className="mb-4 opacity-90">
            <svg width="56" height="56" viewBox="0 0 100 100" fill="none">
              <circle cx="50" cy="50" r="46" stroke="rgba(200,168,75,0.6)" strokeWidth="1.5"/>
              <path d="M50 4 A46 46 0 0 1 50 96 A23 23 0 0 1 50 50 A23 23 0 0 0 50 4Z" fill="rgba(200,168,75,0.18)"/>
              <circle cx="50" cy="27" r="11.5" fill="rgba(200,168,75,0.25)" stroke="rgba(200,168,75,0.5)" strokeWidth="1"/>
              <circle cx="50" cy="73" r="11.5" fill="rgba(200,168,75,0.08)" stroke="rgba(200,168,75,0.3)" strokeWidth="1"/>
              <circle cx="50" cy="27" r="4" fill="rgba(200,168,75,0.7)"/>
              <circle cx="50" cy="73" r="4" fill="rgba(200,168,75,0.2)"/>
              {[0,45,90,135,180,225,270,315].map((deg, i) => (
                <g key={i} transform={`rotate(${deg} 50 50)`}>
                  <line x1="50" y1="2" x2="50" y2="10" stroke="rgba(200,168,75,0.55)" strokeWidth="2" strokeLinecap="round"/>
                </g>
              ))}
            </svg>
          </div>
          <h1
            className="text-gold-gradient text-5xl font-black tracking-[0.2em]"
            style={{ fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif", textShadow: "0 2px 24px rgba(200,168,75,0.25)" }}
          >
            八字排盘
          </h1>
          <p className="mt-2 text-xs tracking-[0.4em]" style={{ color: "rgba(200,168,75,0.5)" }}>
            命理 · 玄机
          </p>
        </div>

        {/* ── 加载视图 ── */}
        {view === "loading" && <LoadingView />}

        {/* ── 结果视图 ── */}
        {view === "result" && result && (
          result.type === "single"
            ? <SingleBaziResultView result={result.data} onBack={handleBack} />
            : <DoubleBaziResultView result={result.data} onBack={handleBack} />
        )}

        {/* ── 表单视图 ── */}
        {view === "form" && (
          <div className="flex flex-col gap-0 animate-fade-in-up pb-10" style={{ animationDelay: "60ms" }}>

            {/* 双人合盘时的人物 Tab */}
            {mode === "couple" && (
              <div className="flex gap-0 mb-6 rounded-full overflow-hidden"
                style={{ border: "1px solid rgba(200,168,75,0.3)", background: "rgba(0,0,0,0.2)" }}>
                {(["第一位（TA）", "第二位（TA）"] as const).map((label, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActivePerson(idx as 0 | 1)}
                    className="flex-1 py-2 text-xs font-medium transition-all duration-200"
                    style={{
                      background: activePerson === idx ? "rgba(200,168,75,0.25)" : "transparent",
                      color: activePerson === idx ? "#f0d080" : "rgba(200,168,75,0.4)",
                      fontFamily: "'Noto Serif SC',serif",
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {/* 表单内容 */}
            <PersonFormPanel
              form={forms[mode === "single" ? 0 : activePerson]}
              onChange={(patch) => updateForm(mode === "single" ? 0 : activePerson, patch)}
            />

            {/* 模式切换 */}
            <div className="flex gap-3 mt-8">
              {(["single", "couple"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => { setMode(m); setActivePerson(0); }}
                  className="flex-1 py-2 text-xs rounded-full transition-all duration-200 flex items-center justify-center gap-1.5"
                  style={{
                    background: mode === m ? "rgba(200,168,75,0.18)" : "rgba(0,0,0,0.2)",
                    border: `1px solid ${mode === m ? "rgba(200,168,75,0.6)" : "rgba(200,168,75,0.2)"}`,
                    color: mode === m ? "#f0d080" : "rgba(200,168,75,0.4)",
                    fontFamily: "'Noto Serif SC',serif",
                  }}
                >
                  {m === "single" ? (
                    <>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
                      </svg>
                      单人排盘
                    </>
                  ) : (
                    <>
                      <svg width="14" height="12" viewBox="0 0 28 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
                        <path d="M27 21v-2a4 4 0 0 0-3-3.87"/><path d="M18 3.13a4 4 0 0 1 0 7.75"/>
                      </svg>
                      双人合盘
                    </>
                  )}
                </button>
              ))}
            </div>

            {/* 立即排盘按钮 */}
            <button
              type="button"
              onClick={handleSubmit}
              className="mt-5 w-full py-4 rounded-full text-lg tracking-[0.3em] flex items-center justify-center gap-3 transition-all duration-200 active:scale-[0.97]"
              style={{
                background: "linear-gradient(135deg, #8b6914 0%, #c8a84b 30%, #f0d080 50%, #c8a84b 70%, #8b6914 100%)",
                color: "#1a0e00",
                fontWeight: 700,
                fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif",
                border: "1px solid rgba(200,168,75,0.8)",
                boxShadow: "0 4px 24px rgba(200,168,75,0.25), 0 1px 0 rgba(255,255,255,0.15) inset",
              }}
            >
              <svg width="22" height="22" viewBox="0 0 100 100" fill="none">
                <circle cx="50" cy="50" r="44" stroke="rgba(26,14,0,0.5)" strokeWidth="2"/>
                <path d="M50 6 A44 44 0 0 1 50 94 A22 22 0 0 1 50 50 A22 22 0 0 0 50 6Z" fill="rgba(26,14,0,0.25)"/>
                <circle cx="50" cy="28" r="11" fill="rgba(26,14,0,0.35)"/>
                <circle cx="50" cy="72" r="11" fill="rgba(26,14,0,0.12)"/>
                <circle cx="50" cy="28" r="4" fill="rgba(26,14,0,0.6)"/>
                <circle cx="50" cy="72" r="4" fill="rgba(26,14,0,0.25)"/>
                {[0,45,90,135,180,225,270,315].map((deg, i) => (
                  <g key={i} transform={`rotate(${deg} 50 50)`}>
                    <line x1="50" y1="2" x2="50" y2="10" stroke="rgba(26,14,0,0.45)" strokeWidth="2.5" strokeLinecap="round"/>
                  </g>
                ))}
              </svg>
              立即排盘
            </button>

            {/* 隐私提示 */}
            <div className="mt-5 flex items-start gap-2 px-1">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="rgba(200,168,75,0.4)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
              </svg>
              <p className="text-[11px] leading-relaxed" style={{ color: "rgba(200,168,75,0.35)" }}>
                您的信息仅用于八字排盘分析，不会存储或泄露给任何第三方。
              </p>
            </div>

          </div>
        )}

      </div>
    </div>
  );
}
