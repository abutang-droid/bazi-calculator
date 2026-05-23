/*
 * 八字排盘 — 主页面
 * Design: 水墨山水背景 + 古铜金色文字 + 毛玻璃表单卡片
 * View: form → loading → result (页内切换，无弹窗)
 */

import { useState } from "react";
import { toast } from "sonner";
import { calcBazi, type BaziResult } from "@/lib/bazi";
import BaziResultView from "@/components/BaziResult";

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
  name: "", year: "", month: "", day: "", hour: "", minute: "",
  gender: "", calendar: "solar", birthplace: "",
});

type ViewState = "form" | "loading" | "result";

// ─── 子组件：下拉选择 ──────────────────────────────────────────────────────────

function InkSelect({
  label, value, onChange, options, placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
  placeholder?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs label-gold">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="select-ink rounded px-2 py-2 text-sm"
      >
        <option value="">{placeholder ?? "请选择"}</option>
        {options.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
    </div>
  );
}

// ─── 子组件：单个人的表单 ──────────────────────────────────────────────────────

function PersonFormPanel({
  form, onChange,
}: {
  form: PersonForm;
  onChange: (patch: Partial<PersonForm>) => void;
}) {
  return (
    <div className="flex flex-col gap-5 animate-fade-in-up">
      {/* 姓名 */}
      <div className="flex flex-col gap-1.5">
        <label className="flex items-center gap-2 label-gold text-sm">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
          </svg>
          姓名
        </label>
        <input
          type="text"
          value={form.name}
          onChange={(e) => onChange({ name: e.target.value })}
          placeholder="请输入姓名"
          className="input-ink rounded px-3 py-2.5 text-sm w-full"
        />
      </div>

      {/* 出生日期与时间 */}
      <div className="flex flex-col gap-2">
        <label className="flex items-center gap-2 label-gold text-sm">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
          </svg>
          出生日期与时间
        </label>
        <div className="grid grid-cols-5 gap-1.5">
          <InkSelect label="年" value={form.year} onChange={(v) => onChange({ year: v })} options={YEARS} />
          <InkSelect label="月" value={form.month} onChange={(v) => onChange({ month: v })} options={MONTHS} />
          <InkSelect label="日" value={form.day} onChange={(v) => onChange({ day: v })} options={DAYS} />
          <InkSelect label="时辰" value={form.hour} onChange={(v) => onChange({ hour: v })} options={HOURS} />
          <InkSelect label="分钟" value={form.minute} onChange={(v) => onChange({ minute: v })} options={MINUTES} />
        </div>
      </div>

      {/* 性别 */}
      <div className="flex flex-col gap-2">
        <label className="flex items-center gap-2 label-gold text-sm">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="8"/><line x1="12" y1="16" x2="12" y2="22"/><line x1="2" y1="12" x2="8" y2="12"/><line x1="16" y1="12" x2="22" y2="12"/>
          </svg>
          性别
        </label>
        <div className="grid grid-cols-2 gap-2">
          {(["male", "female"] as const).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => onChange({ gender: g })}
              className={`rounded py-2.5 text-sm font-medium border transition-all duration-200 flex items-center justify-center gap-1.5 ${
                form.gender === g ? "btn-option-active" : "btn-option-inactive"
              }`}
            >
              {g === "male" ? (
                <>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="10" cy="14" r="5"/><line x1="21" y1="3" x2="15" y2="9"/><polyline points="15 3 21 3 21 9"/>
                  </svg>
                  男
                </>
              ) : (
                <>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="8" r="5"/><line x1="12" y1="13" x2="12" y2="21"/><line x1="9" y1="18" x2="15" y2="18"/>
                  </svg>
                  女
                </>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* 历法类型 */}
      <div className="flex flex-col gap-2">
        <label className="flex items-center gap-2 label-gold text-sm">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
          </svg>
          历法类型
        </label>
        <div className="grid grid-cols-2 gap-2">
          {(["solar", "lunar"] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onChange({ calendar: c })}
              className={`rounded py-2.5 text-sm font-medium border transition-all duration-200 ${
                form.calendar === c ? "btn-option-active" : "btn-option-inactive"
              }`}
            >
              {c === "solar" ? "公历" : "农历"}
            </button>
          ))}
        </div>
      </div>

      {/* 出生地 */}
      <div className="flex flex-col gap-1.5">
        <label className="flex items-center gap-2 label-gold text-sm">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
          </svg>
          出生地
        </label>
        <select
          value={form.birthplace}
          onChange={(e) => onChange({ birthplace: e.target.value })}
          className="select-ink rounded px-3 py-2.5 text-sm w-full"
        >
          <option value="">请选择出生地</option>
          {PROVINCES.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
      </div>
    </div>
  );
}

// ─── 加载动画 ─────────────────────────────────────────────────────────────────

function LoadingView() {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-6 animate-fade-in">
      {/* 旋转八卦 */}
      <div className="relative w-20 h-20">
        <svg
          width="80" height="80" viewBox="0 0 100 100" fill="none"
          className="animate-spin"
          style={{ animationDuration: "3s" }}
        >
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
        {/* 中心光点 */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-3 h-3 rounded-full" style={{ background: "rgba(200,168,75,0.8)", boxShadow: "0 0 12px rgba(200,168,75,0.6)" }} />
        </div>
      </div>
      <div className="text-center">
        <p className="text-sm font-medium" style={{ color: "#c8a84b", fontFamily: "'ZCOOL XiaoWei','Noto Serif SC',serif", letterSpacing: "0.2em" }}>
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
  const [result, setResult] = useState<BaziResult | null>(null);

  const updateForm = (idx: 0 | 1, patch: Partial<PersonForm>) => {
    setForms((prev) => {
      const next = [...prev] as [PersonForm, PersonForm];
      next[idx] = { ...next[idx], ...patch };
      return next;
    });
  };

  const handleSubmit = () => {
    const f = forms[0];
    if (!f.name || !f.year || !f.month || !f.day || !f.hour || !f.minute || !f.gender || !f.birthplace) {
      toast.error("请完整填写所有信息", {
        style: { background: "#1a1208", color: "#f0d080", border: "1px solid rgba(200,168,75,0.4)" },
      });
      return;
    }
    if (mode === "couple") {
      const f2 = forms[1];
      if (!f2.name || !f2.year || !f2.month || !f2.day || !f2.hour || !f2.minute || !f2.gender || !f2.birthplace) {
        toast.error("请完整填写第二位的信息", {
          style: { background: "#1a1208", color: "#f0d080", border: "1px solid rgba(200,168,75,0.4)" },
        });
        return;
      }
    }

    // 切换到加载状态
    setView("loading");
    window.scrollTo({ top: 0, behavior: "smooth" });

    // 模拟推算延迟，增加仪式感
    setTimeout(() => {
      try {
        const r = calcBazi(
          f.name,
          f.gender as "male" | "female",
          parseInt(f.year),
          parseInt(f.month),
          parseInt(f.day),
          parseInt(f.hour),
          parseInt(f.minute),
        );
        setResult(r);
        setView("result");
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch {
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
      className="min-h-screen w-full flex flex-col items-center justify-start overflow-x-hidden"
      style={{
        backgroundImage: `url(/manus-storage/bazi_bg_8c41eec4.png)`,
        backgroundSize: "cover",
        backgroundPosition: "center top",
        backgroundRepeat: "no-repeat",
      }}
    >
      {/* 背景遮罩 */}
      <div className="absolute inset-0 bg-black/25 pointer-events-none" style={{ minHeight: "100%" }} />

      <div className="relative z-10 w-full max-w-[420px] mx-auto px-4 py-6 flex flex-col gap-0">

        {/* ── 标题区（始终显示） ── */}
        <div className="flex flex-col items-center pt-4 pb-6 animate-fade-in-up" style={{ animationDelay: "0ms" }}>
          <div className="mb-3 opacity-80">
            <svg width="52" height="52" viewBox="0 0 100 100" fill="none">
              <circle cx="50" cy="50" r="46" stroke="rgba(200,168,75,0.5)" strokeWidth="1.5"/>
              <path d="M50 4 A46 46 0 0 1 50 96 A23 23 0 0 1 50 50 A23 23 0 0 0 50 4Z" fill="rgba(200,168,75,0.15)"/>
              <circle cx="50" cy="27" r="11.5" fill="rgba(200,168,75,0.2)" stroke="rgba(200,168,75,0.4)" strokeWidth="1"/>
              <circle cx="50" cy="73" r="11.5" fill="rgba(200,168,75,0.08)" stroke="rgba(200,168,75,0.3)" strokeWidth="1"/>
              <circle cx="50" cy="27" r="4" fill="rgba(200,168,75,0.6)"/>
              <circle cx="50" cy="73" r="4" fill="rgba(200,168,75,0.2)"/>
              {[0,45,90,135,180,225,270,315].map((deg, i) => (
                <g key={i} transform={`rotate(${deg} 50 50)`}>
                  <line x1="50" y1="2" x2="50" y2="10" stroke="rgba(200,168,75,0.5)" strokeWidth="2" strokeLinecap="round"/>
                </g>
              ))}
            </svg>
          </div>
          <h1
            className="text-gold-gradient text-4xl font-black tracking-widest leading-tight"
            style={{ fontFamily: "'ZCOOL XiaoWei', 'Noto Serif SC', serif", textShadow: "0 2px 20px rgba(200,168,75,0.3)" }}
          >
            八字排盘
          </h1>
          <p className="mt-1.5 text-xs tracking-[0.3em] opacity-60" style={{ color: "#c8a84b" }}>
            命理 · 玄机
          </p>
        </div>

        {/* ── 加载视图 ── */}
        {view === "loading" && <LoadingView />}

        {/* ── 结果视图 ── */}
        {view === "result" && result && (
          <BaziResultView result={result} onBack={handleBack} />
        )}

        {/* ── 表单视图 ── */}
        {view === "form" && (
          <>
            {/* 表单卡片 */}
            <div className="glass-card rounded-xl px-5 py-5 animate-fade-in-up corner-frame" style={{ animationDelay: "80ms" }}>
              {/* 双人合盘时的人物 Tab */}
              {mode === "couple" && (
                <div className="flex gap-2 mb-5">
                  {(["第一位（TA）", "第二位（TA）"] as const).map((label, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActivePerson(idx as 0 | 1)}
                      className={`flex-1 py-2 rounded text-sm font-medium transition-all duration-200 ${
                        activePerson === idx ? "person-tab-active" : "person-tab-inactive"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              <PersonFormPanel
                form={forms[mode === "single" ? 0 : activePerson]}
                onChange={(patch) => updateForm(mode === "single" ? 0 : activePerson, patch)}
              />
            </div>

            {/* 模式切换 */}
            <div className="mt-4 glass-card rounded-xl overflow-hidden animate-fade-in-up" style={{ animationDelay: "160ms" }}>
              <div className="flex">
                {(["single", "couple"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => { setMode(m); setActivePerson(0); }}
                    className={`flex-1 py-3 text-sm font-medium transition-all duration-200 flex items-center justify-center gap-2 ${
                      mode === m ? "tab-mode-active" : "tab-mode-inactive"
                    }`}
                  >
                    {m === "single" ? (
                      <>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
                        </svg>
                        单人排盘
                      </>
                    ) : (
                      <>
                        <svg width="16" height="14" viewBox="0 0 28 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
                          <path d="M27 21v-2a4 4 0 0 0-3-3.87"/><path d="M18 3.13a4 4 0 0 1 0 7.75"/>
                        </svg>
                        双人合盘
                      </>
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* 立即排盘按钮 */}
            <div className="mt-4 animate-fade-in-up" style={{ animationDelay: "220ms" }}>
              <div className="relative">
                <div className="absolute -inset-1 rounded-xl opacity-40"
                  style={{ background: "linear-gradient(135deg, rgba(200,168,75,0.6), transparent, rgba(200,168,75,0.6))", padding: "1px" }}>
                  <div className="w-full h-full rounded-xl" style={{ background: "transparent" }} />
                </div>
                <button
                  type="button"
                  onClick={handleSubmit}
                  className="btn-gold relative w-full rounded-xl py-4 text-xl tracking-[0.25em] flex items-center justify-center gap-3"
                  style={{ fontFamily: "'ZCOOL XiaoWei', 'Noto Serif SC', serif" }}
                >
                  <svg width="26" height="26" viewBox="0 0 100 100" fill="none">
                    <circle cx="50" cy="50" r="44" stroke="rgba(26,14,0,0.6)" strokeWidth="2"/>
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
              </div>
            </div>

            {/* 隐私保护 */}
            <div className="mt-4 mb-6 flex items-start gap-2.5 px-1 animate-fade-in-up" style={{ animationDelay: "280ms" }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(200,168,75,0.5)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
              </svg>
              <div>
                <p className="text-xs font-medium" style={{ color: "rgba(200,168,75,0.6)" }}>隐私保护</p>
                <p className="text-xs mt-0.5" style={{ color: "rgba(200,168,75,0.35)" }}>
                  我们严格保护您的个人信息，所有数据仅用于八字排盘分析，不会存储或泄露给任何第三方。
                </p>
              </div>
            </div>
          </>
        )}

      </div>
    </div>
  );
}
