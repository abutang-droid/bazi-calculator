/**
 * 八字排盘 — 主页面 v5
 * Design Philosophy: OraSage · 淡紫薄雾 · 浅金点睛
 *
 * - 淡紫薄雾背景 #F7F4FA，白色卡片浮层
 * - 品牌金 #D9A441 为主强调色
 * - 深紫 #2E295B 标题，紫灰 #5D5973 正文
 * - Noto Serif SC 标题，Noto Sans SC 正文
 * - 圆角 18-24px 卡片，柔和阴影
 */

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { getCityCoords, preloadCityData, searchCities, type CityRecord } from "@/lib/cityData";
import { getLeapMonthOfYear, preloadDecade } from "@/lib/lunarData";
import { toast } from "sonner";
import {
  loadLunarLib,
  calcSingleBazi, calcDoubleBazi,
  type SingleBaziResult, type DoubleBaziResult,
} from "@/lib/bazi";
import { SingleBaziResultView, DoubleBaziResultView } from "@/components/BaziResult";
import { WheelPicker } from "@/components/WheelPicker";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { getLoginUrl } from "@/const";
import { Link } from "wouter";

// ─── 数据 ─────────────────────────────────────────────────────────────────────
const YEARS = Array.from({ length: 120 }, (_, i) => String(2024 - i));
const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"));
const DAYS = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, "0"));
const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));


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
  birthplace: { city: string; country: string; lng?: number; timezone?: string };
}

const emptyForm = (): PersonForm => ({
  name: "", year: "1990", month: "01", day: "01", hour: "08", minute: "00",
  gender: "", calendar: "solar",
  birthplace: { city: "", country: "" },
});

type ViewState = "form" | "loading" | "result";
type ResultData =
  | { type: "single"; data: SingleBaziResult }
  | { type: "double"; data: DoubleBaziResult };

// ─── OraSage 设计常量 ─────────────────────────────────────────────────────────
const GOLD       = "#D9A441";   // Brand Gold
const GOLD_LIGHT = "#F0B354";   // Hover Gold
const GOLD_FAINT = "rgba(217,164,65,0.18)";
const GOLD_GHOST = "rgba(217,164,65,0.08)";
const HEADING    = "#2E295B";   // Ink Purple
const BODY_CLR   = "#5D5973";   // Body Purple Gray
const MUTED_CLR  = "#7F778B";   // Muted
const BG_PAGE    = "#F7F4FA";   // Lavender Mist
const BG_CARD    = "#FFFFFF";   // White card
const BORDER_CLR = "#E7E1EE";   // Mist Border
const SERIF      = "'Noto Serif SC','Source Han Serif SC',serif";
const SANS       = "'Noto Sans SC','PingFang SC',sans-serif";
// Legacy aliases (for gradual migration)
const G_BRIGHT   = GOLD;
const G_MID      = GOLD;
const G_DIM      = "rgba(217,164,65,0.7)";
const G_FAINT    = GOLD_FAINT;
const G_GHOST    = GOLD_GHOST;
const INK_DEEP   = BG_PAGE;
const INK_PANEL  = BG_CARD;

// ─── 原子组件 ─────────────────────────────────────────────────────────────────

/** OraSage 分隔线 */
function GoldRule({ my = "1rem" }: { my?: string }) {
  return (
    <div style={{ margin: `${my} 0`, height: "1px",
      background: `linear-gradient(to right, transparent, ${G_FAINT} 30%, ${G_FAINT} 70%, transparent)` }} />
  );
}

/** 区块标签 */
function FieldLabel({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 mb-3">
      <span style={{ color: G_DIM, display: "flex", alignItems: "center" }}>{icon}</span>
      <span style={{ color: G_DIM, fontFamily: SERIF, fontSize: "0.7rem", letterSpacing: "0.25em" }}>
        {children}
      </span>
    </div>
  );
}

/** 选项按钮（性别/历法） */
function OptionBtn({
  active, onClick, children,
}: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex-1 py-2 flex items-center justify-center gap-1.5 transition-all duration-200 active:scale-[0.97]"
      style={{
        background: active ? G_GHOST : "transparent",
        border: `1px solid ${active ? G_MID : G_FAINT}`,
        color: active ? G_BRIGHT : G_DIM,
        fontFamily: SERIF,
        fontSize: "0.8125rem",
        letterSpacing: "0.12em",
        borderRadius: "2px",
        boxShadow: active ? `0 0 10px rgba(200,168,75,0.12)` : "none",
      }}
    >
      {children}
    </button>
  );
}

// ─── SVG 图标 ─────────────────────────────────────────────────────────────────
const IUser = () => <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>;
const ICal  = () => <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>;
const IGender = () => <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="8"/><line x1="12" y1="16" x2="12" y2="22"/><line x1="2" y1="12" x2="8" y2="12"/><line x1="16" y1="12" x2="22" y2="12"/></svg>;
const IPin  = () => <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>;
const IMale = () => <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="10" cy="14" r="5"/><line x1="21" y1="3" x2="15" y2="9"/><polyline points="15 3 21 3 21 9"/></svg>;
const IFemale = () => <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="5"/><line x1="12" y1="13" x2="12" y2="21"/><line x1="9" y1="18" x2="15" y2="18"/></svg>;

// ─── 太极 SVG ─────────────────────────────────────────────────────────────────
function TaijiSVG({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      <circle cx="50" cy="50" r="46" stroke={GOLD_FAINT} strokeWidth="1.5"/>
      <path d="M50 4 A46 46 0 0 1 50 96 A23 23 0 0 1 50 50 A23 23 0 0 0 50 4Z" fill={GOLD_GHOST}/>
      <circle cx="50" cy="27" r="11.5" fill={GOLD_GHOST} stroke={GOLD_FAINT} strokeWidth="1"/>
      <circle cx="50" cy="73" r="11.5" fill="rgba(217,164,65,0.04)" stroke={GOLD_FAINT} strokeWidth="1"/>
      <circle cx="50" cy="27" r="4" fill="rgba(217,164,65,0.75)"/>
      <circle cx="50" cy="73" r="4" fill="rgba(217,164,65,0.25)"/>
      {[0,45,90,135,180,225,270,315].map((deg, i) => (
        <g key={i} transform={`rotate(${deg} 50 50)`}>
          <line x1="50" y1="2" x2="50" y2="10" stroke={GOLD} strokeWidth="2" strokeLinecap="round" opacity="0.6"/>
        </g>
      ))}
    </svg>
  );
}

// ─── 加载视图 ─────────────────────────────────────────────────────────────────
function LoadingView() {
  return (
    <div className="flex flex-col items-center justify-center py-28 gap-8 animate-fade-in-up">
      <div className="relative w-20 h-20">
        <svg width="80" height="80" viewBox="0 0 100 100" fill="none"
          className="animate-spin" style={{ animationDuration: "3s" }}>
          <circle cx="50" cy="50" r="46" stroke={GOLD_FAINT} strokeWidth="1.5"/>
          <path d="M50 4 A46 46 0 0 1 50 96 A23 23 0 0 1 50 50 A23 23 0 0 0 50 4Z" fill={GOLD_GHOST}/>
          <circle cx="50" cy="27" r="11.5" fill={GOLD_GHOST}/>
          <circle cx="50" cy="73" r="11.5" fill="rgba(217,164,65,0.04)"/>
          <circle cx="50" cy="27" r="4" fill="rgba(217,164,65,0.65)"/>
          <circle cx="50" cy="73" r="4" fill="rgba(217,164,65,0.2)"/>
          {[0,45,90,135,180,225,270,315].map((deg, i) => (
            <g key={i} transform={`rotate(${deg} 50 50)`}>
              <line x1="50" y1="2" x2="50" y2="10" stroke={GOLD} strokeWidth="2" strokeLinecap="round" opacity="0.6"/>
            </g>
          ))}
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-3 h-3 rounded-full"
            style={{ background: GOLD, boxShadow: `0 0 16px ${GOLD_FAINT}` }} />
        </div>
      </div>
      <div className="text-center">
        <p style={{ color: HEADING, fontFamily: SERIF, fontSize: "0.875rem", fontWeight: 600, letterSpacing: "0.25em" }}>
          正在推演命盘
        </p>
        <p style={{ color: MUTED_CLR, fontFamily: SANS, fontSize: "0.75rem", marginTop: "0.375rem", letterSpacing: "0.15em" }}>
          天干地支 · 五行流转
        </p>
      </div>
    </div>
  );
}

// ─── 全局城市搜索输入 ────────────────────────────────────────────────────────────
interface CitySearchValue {
  city: string;
  country: string;
  lng?: number;
  timezone?: string;
}

function CitySearchInput({
  value,
  onChange,
}: {
  value: CitySearchValue;
  onChange: (v: CitySearchValue) => void;
}) {
  const [query, setQuery] = useState(value.city ? `${value.city}${value.country ? ` · ${value.country}` : ''}` : "");
  const [suggestions, setSuggestions] = useState<CityRecord[]>([]);
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // 点击外部关闭
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const q = e.target.value;
    setQuery(q);
    if (q.length >= 1) {
      const results = searchCities(q, 8);
      setSuggestions(results);
      setOpen(results.length > 0);
    } else {
      setSuggestions([]);
      setOpen(false);
      onChange({ city: '', country: '' });
    }
  };

  const handleSelect = (city: CityRecord) => {
    const label = city.country && city.country !== '中国'
      ? `${city.city} · ${city.country}`
      : city.city;
    setQuery(label);
    setOpen(false);
    onChange({
      city: city.city,
      country: city.country || '',
      lng: city.lng,
      timezone: city.timezone,
    });
  };

  const handleClear = () => {
    setQuery('');
    setSuggestions([]);
    setOpen(false);
    onChange({ city: '', country: '' });
  };

  return (
    <div className="relative" ref={containerRef}>
      <div
        className="flex items-center"
        style={{
          borderBottom: `1px solid ${focused ? 'rgba(200,168,75,0.6)' : 'rgba(200,168,75,0.22)'}`,
          transition: 'border-color 0.2s',
        }}
      >
        <input
          type="text"
          value={query}
          onChange={handleInput}
          onFocus={() => { setFocused(true); if (query.length >= 1) setOpen(suggestions.length > 0); }}
          onBlur={() => setFocused(false)}
          placeholder="搜索城市（中文 / 拼音首字母，如 BJ）"
          style={{
            flex: 1,
            background: 'transparent',
            border: 'none',
            color: 'rgba(240,208,128,0.9)',
            fontFamily: "'Noto Serif SC',serif",
            fontSize: '0.9rem',
            padding: '0.5rem 0',
            outline: 'none',
            caretColor: '#c8a84b',
          }}
        />
        {query && (
          <button
            type="button"
            onClick={handleClear}
            style={{ color: 'rgba(200,168,75,0.4)', padding: '0 4px', lineHeight: 1, fontSize: '1rem' }}
          >
            ×
          </button>
        )}
      </div>
      {value.lng !== undefined && (
        <div style={{ fontSize: '0.65rem', color: 'rgba(200,168,75,0.45)', marginTop: '0.25rem', letterSpacing: '0.08em' }}>
          经度 {value.lng > 0 ? `东经${value.lng.toFixed(1)}°` : `西经${Math.abs(value.lng).toFixed(1)}°`}
          {' · '}时区 UTC{value.timezone || '+8'}
        </div>
      )}
      {open && suggestions.length > 0 && (
        <div
          className="absolute left-0 right-0 z-50 rounded-lg overflow-hidden"
          style={{
            top: 'calc(100% + 4px)',
            background: 'rgba(14,12,8,0.97)',
            border: '1px solid rgba(200,168,75,0.35)',
            boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
          }}
        >
          {suggestions.map((city, i) => (
            <button
              key={i}
              type="button"
              onMouseDown={(e) => { e.preventDefault(); handleSelect(city); }}
              className="w-full text-left px-3 py-2 transition-colors"
              style={{
                background: 'transparent',
                borderBottom: i < suggestions.length - 1 ? '1px solid rgba(200,168,75,0.08)' : 'none',
              }}
              onMouseEnter={e => (e.currentTarget.style.background = 'rgba(200,168,75,0.08)')}
              onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
            >
              <div className="flex items-center justify-between">
                <span style={{ color: 'rgba(240,208,128,0.9)', fontFamily: "'Noto Serif SC',serif", fontSize: '0.875rem', fontWeight: 500 }}>
                  {city.city}
                </span>
                <div className="flex items-center gap-2">
                  {/* 拼音首字母标记 */}
                  {(city as import('@/lib/cityData').CityRecord).pinyin && (
                    <span style={{
                      fontSize: '0.6rem',
                      color: 'rgba(200,168,75,0.35)',
                      fontFamily: 'monospace',
                      letterSpacing: '0.05em',
                    }}>
                      {(city as import('@/lib/cityData').CityRecord).pinyin}
                    </span>
                  )}
                  {/* 省份 / 国家 */}
                  <span style={{
                    fontSize: '0.7rem',
                    color: 'rgba(200,168,75,0.5)',
                    letterSpacing: '0.03em',
                    background: 'rgba(200,168,75,0.08)',
                    padding: '1px 6px',
                    borderRadius: '3px',
                  }}>
                    {city.country && city.country !== '中国' ? city.country : city.province || ''}
                  </span>
                </div>
              </div>
              {/* 第二行：经度信息 */}
              {city.lng !== undefined && (
                <div style={{ fontSize: '0.6rem', color: 'rgba(200,168,75,0.28)', marginTop: '1px' }}>
                  {city.lng > 0 ? `东经 ${city.lng.toFixed(2)}°` : `西经 ${Math.abs(city.lng).toFixed(2)}°`}
                  {city.timezone && <span style={{ marginLeft: '0.4rem' }}>· UTC{city.timezone}</span>}
                </div>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── 表单面板 ─────────────────────────────────────────────────────────────────
function PersonFormPanel({ form, onChange }: {
  form: PersonForm;
  onChange: (patch: Partial<PersonForm>) => void;
}) {
  const isLunar = form.calendar === "lunar";
  const [leapMonth, setLeapMonth] = useState<number>(0); // 0 = 无闰月

  // ── 农历：当年份变化时，查询该年闰月 ─────────────────────────────────────────
  useEffect(() => {
    if (!isLunar) { setLeapMonth(0); return; }
    const y = parseInt(form.year) || 1990;
    preloadDecade(y);
    getLeapMonthOfYear(y).then(setLeapMonth);
  }, [form.year, isLunar]);

  // ── 农历月份选项：正常12个月，若有闰月则在对应月后插入「闰X月」 ──────────────
  const lunarMonths = useMemo(() => {
    const base = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"));
    if (!isLunar || leapMonth === 0) return base;
    // 在 leapMonth 后插入「闰X月」，用特殊前缀 "L" 区分
    const result: string[] = [];
    for (const m of base) {
      result.push(m);
      if (parseInt(m) === leapMonth) result.push(`L${String(leapMonth).padStart(2, "0")}`);
    }
    return result;
  }, [isLunar, leapMonth]);

  // ── 日期联动：根据年月动态计算当月最大天数 ──────────────────────────────────
  const dynamicDays = useMemo(() => {
    const y = parseInt(form.year) || 1990;
    const m = parseInt(form.month) || 1;
    // 农历月固定 29-30 天；公历用 Date API
    const max = isLunar ? 30 : new Date(y, m, 0).getDate();
    return Array.from({ length: max }, (_, i) => String(i + 1).padStart(2, "0"));
  }, [form.year, form.month, isLunar]);

  // 当月最大天数变化时，若当前选中日超出范围则自动修正
  useEffect(() => {
    const maxDay = dynamicDays.length;
    if (parseInt(form.day) > maxDay) {
      onChange({ day: String(maxDay).padStart(2, "0") });
    }
  }, [dynamicDays, form.day, onChange]);

  // 当历法切换时，重置月份为普通月份（避免「L02」在公历模式下残留）
  useEffect(() => {
    if (!isLunar && form.month.startsWith("L")) {
      onChange({ month: form.month.slice(1) });
    }
  }, [isLunar, form.month, onChange]);

  return (
    <div className="flex flex-col px-5 py-5" style={{ gap: "1.5rem" }}>

      {/* 姓名 */}
      <div>
        <FieldLabel icon={<IUser />}>姓名</FieldLabel>
        <input
          type="text"
          value={form.name}
          onChange={(e) => onChange({ name: e.target.value })}
          placeholder="请输入姓名"
          style={{
            width: "100%",
            background: BG_CARD,
            border: `1.5px solid ${BORDER_CLR}`,
            borderRadius: "12px",
            color: HEADING,
            fontFamily: SANS,
            fontSize: "1rem",
            padding: "0.75rem 1rem",
            outline: "none",
            caretColor: GOLD,
            transition: "border-color 0.2s, box-shadow 0.2s",
          }}
          onFocus={(e) => {
            e.target.style.borderColor = GOLD;
            e.target.style.boxShadow = `0 0 0 3px ${GOLD_FAINT}`;
          }}
          onBlur={(e) => {
            e.target.style.borderColor = BORDER_CLR;
            e.target.style.boxShadow = "none";
          }}
        />
      </div>

      {/* 出生日期与时间 */}
      <div>
        <FieldLabel icon={<ICal />}>出生日期与时间</FieldLabel>
        <div className="flex gap-1">
          <WheelPicker label="年" options={YEARS}   value={form.year}   onChange={(v) => onChange({ year: v })} />
          <WheelPicker
            label="月"
            options={isLunar ? lunarMonths : MONTHS}
            value={form.month}
            onChange={(v) => onChange({ month: v })}
            formatLabel={(v) => v.startsWith("L") ? `闰${parseInt(v.slice(1))}` : v}
          />
          <WheelPicker label="日" options={dynamicDays} value={form.day} onChange={(v) => onChange({ day: v })} />
          <WheelPicker label="时" options={HOURS}   value={form.hour}   onChange={(v) => onChange({ hour: v })} />
          <WheelPicker label="分" options={MINUTES} value={form.minute} onChange={(v) => onChange({ minute: v })} />
        </div>
        {isLunar && leapMonth > 0 && (
          <p style={{ color: GOLD, fontFamily: SANS, fontSize: '0.75rem', marginTop: '0.375rem', letterSpacing: '0.05em' }}>
            {parseInt(form.year)}年闰{leapMonth}月
          </p>
        )}
      </div>

      {/* 性别 */}
      <div>
        <FieldLabel icon={<IGender />}>性别</FieldLabel>
        <div className="flex gap-3">
          <OptionBtn active={form.gender === "male"} onClick={() => onChange({ gender: "male" })}>
            <IMale /> 男
          </OptionBtn>
          <OptionBtn active={form.gender === "female"} onClick={() => onChange({ gender: "female" })}>
            <IFemale /> 女
          </OptionBtn>
        </div>
      </div>

      {/* 历法类型 */}
      <div>
        <FieldLabel icon={<ICal />}>历法类型</FieldLabel>
        <div className="flex gap-3">
          <OptionBtn active={form.calendar === "solar"} onClick={() => onChange({ calendar: "solar" })}>
            公历
          </OptionBtn>
          <OptionBtn active={form.calendar === "lunar"} onClick={() => onChange({ calendar: "lunar" })}>
            农历
          </OptionBtn>
        </div>
      </div>

      {/* 出生地 */}
      <div>
        <FieldLabel icon={<IPin />}>出生地</FieldLabel>
        <CitySearchInput
          value={form.birthplace}
          onChange={(v) => onChange({ birthplace: v })}
        />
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
  const { user, isAuthenticated } = useAuth();
  const utils = trpc.useUtils();
  const saveRecord = trpc.bazi.saveRecord.useMutation({
    onSuccess: () => {
      utils.bazi.getRecords.invalidate();
    },
    onError: (err) => {
      console.error("[保存排盘记录失败]", err);
      toast.error("排盘记录保存失败，请稍后重试");
    },
  });
  // 本地农历数据模块始终可用，无需等待 CDN 加载
  useEffect(() => {
    loadLunarLib();
    preloadCityData(); // 预加载城市数据
  }, []);

  const updateForm = (idx: 0 | 1, patch: Partial<PersonForm>) => {
    setForms((prev) => {
      const next = [...prev] as [PersonForm, PersonForm];
      next[idx] = { ...next[idx], ...patch };
      return next;
    });
  };

  const handleSubmit = () => {
    const f0 = forms[0];
    if (!f0.name || !f0.gender) {
      toast.error("请填写完整的姓名和性别");
      return;
    }
    if (mode === "couple" && (!forms[1].name || !forms[1].gender)) {
      toast.error("请填写第二位的姓名和性别");
      return;
    }
    setView("loading");
    window.scrollTo({ top: 0, behavior: "smooth" });

    // 延迟 1.8s 展示加载动画，然后异步计算
    setTimeout(async () => {
      try {
        // 异步查询城市经纬度（用于真太阳时修正）
        const toInput = async (f: PersonForm) => {
          const cityName = f.birthplace.city;
          const coords = f.birthplace.lng !== undefined
            ? { lng: f.birthplace.lng, lat: 0, timezone: f.birthplace.timezone || '+8' }
            : (cityName ? await getCityCoords(cityName) : null);
          // 解析闰月标志：如果月份以 'L' 开头（如 'L02'），则为闰月
          const rawMonth = f.month;
          const isLeapMonth = rawMonth.startsWith('L');
          const monthNum = parseInt(isLeapMonth ? rawMonth.slice(1) : rawMonth);
          return {
            name: f.name,
            gender: f.gender as "male" | "female",
            year: parseInt(f.year),
            month: monthNum,
            day: parseInt(f.day),
            hour: parseInt(f.hour),
            minute: parseInt(f.minute),
            calendar: f.calendar === "solar" ? ("gregorian" as const) : ("lunar" as const),
            ...(isLeapMonth ? { isLeapMonth: true } : {}),
            birthplace: [f.birthplace.country, f.birthplace.city].filter(Boolean).join(' '),
            cityName: cityName || undefined,
            ...(coords ? { lng: coords.lng, lat: coords.lat, timezone: coords.timezone } : {}),
          };
        };

        if (mode === "single") {
          const input0 = await toInput(f0);
          const data = await calcSingleBazi(input0);
          setResult({ type: "single", data });
          // 已登录则自动保存排盘记录
          if (isAuthenticated) {
            saveRecord.mutate({
              type: "single",
              name1: f0.name,
              inputData: input0,
              resultSummary: {
                riZhu: data.riZhu,
                strength: data.strength,
                wuXing: data.wuXing,
                favorable: data.favorable,
                unfavorable: data.unfavorable,
              },
            });
          }
        } else {
          const [input0, input1] = await Promise.all([toInput(f0), toInput(forms[1])]);
          const data = await calcDoubleBazi(input0, input1);
          setResult({ type: "double", data });
          // 已登录则自动保存合盘记录
          if (isAuthenticated) {
            saveRecord.mutate({
              type: "couple",
              name1: f0.name,
              name2: forms[1].name,
              inputData: { person1: input0, person2: input1 },
              resultSummary: {
                score: data.score,
                rating: data.rating,
              },
            });
          }
        }
        setView("result");
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch (err) {
        console.error(err);
        toast.error("排盘计算出错，请检查输入信息");
        setView("form");
      }
    }, 1800);
  };

  const handleBack = () => {
    setView("form");
    setResult(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  // 单人结果页点击「与TA合盘」：将第一人数据带入双人模式
  const handleStartDouble = () => {
    // 如果当前有单人结果，将第一人表单保留，切换到双人模式并展示表单
    setMode("couple");
    setActivePerson(1); // 跳到第二人输入
    setView("form");
    setResult(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div
      className="min-h-screen w-full"
      style={{ background: BG_PAGE }}
    >
      {/* ── 最大宽度容器 ── */}
      <div
        className="w-full mx-auto min-h-screen flex flex-col"
        style={{ maxWidth: "480px", background: BG_PAGE }}
      >

        {/* ══ 顶部导航栏 ══ */}
        <div
          className="flex items-center justify-between px-5 py-3.5"
          style={{
            background: BG_CARD,
            borderBottom: `1px solid ${BORDER_CLR}`,
            boxShadow: "0 1px 8px rgba(46,41,91,0.06)",
          }}
        >
          <span style={{ fontFamily: SERIF, fontSize: "0.875rem", fontWeight: 600, letterSpacing: "0.15em", color: HEADING }}>
            八字排盘
          </span>
          <div className="flex items-center gap-3">
            {isAuthenticated ? (
              <>
                <Link href="/history">
                  <span
                    className="cursor-pointer transition-colors duration-200"
                    style={{ fontFamily: SANS, fontSize: "0.8rem", color: BODY_CLR }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = GOLD)}
                    onMouseLeave={(e) => (e.currentTarget.style.color = BODY_CLR)}
                  >
                    历史记录
                  </span>
                </Link>
                <span style={{ color: BORDER_CLR, fontSize: "0.75rem" }}>|</span>
                <span style={{ fontFamily: SANS, fontSize: "0.8rem", color: GOLD, fontWeight: 500 }}>
                  {user?.name || "已登录"}
                </span>
              </>
            ) : (
              <a
                href={getLoginUrl()}
                style={{
                  fontFamily: SANS,
                  fontSize: "0.8rem",
                  fontWeight: 500,
                  color: "#FFFFFF",
                  textDecoration: "none",
                  padding: "0.375rem 1rem",
                  background: GOLD,
                  borderRadius: "8px",
                  transition: "background 0.2s, transform 0.15s",
                  boxShadow: "0 2px 8px rgba(217,164,65,0.28)",
                }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLElement).style.background = GOLD_LIGHT;
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLElement).style.background = GOLD;
                }}
              >
                登录
              </a>
            )}
          </div>
        </div>
        {/* ══ 顶部标题区 ══ */}
        <div className="flex flex-col items-center pt-12 pb-6 px-6">
          {/* 太极图 */}
          <TaijiSVG size={52} />

          {/* 主标题 */}
          <h1
            style={{
              marginTop: "1rem",
              fontFamily: SERIF,
              fontSize: "2.75rem",
              fontWeight: 900,
              letterSpacing: "0.22em",
              color: G_BRIGHT,
              textShadow: `0 0 30px rgba(200,168,75,0.25)`,
              lineHeight: 1.1,
            }}
          >
            八字排盘
          </h1>

          {/* 副标题 */}
          <p style={{
            marginTop: "0.5rem",
            fontFamily: SERIF,
            fontSize: "0.7rem",
            letterSpacing: "0.55em",
            color: G_FAINT,
          }}>
            命理 · 玄机
          </p>

          {/* 装饰横线 */}
          <div className="w-full mt-5 flex items-center gap-3">
            <div className="flex-1 h-px" style={{ background: `linear-gradient(to right, transparent, ${G_FAINT})` }} />
            <span style={{ color: G_FAINT, fontFamily: SERIF, fontSize: "0.625rem", letterSpacing: "0.3em" }}>
              天干地支
            </span>
            <div className="flex-1 h-px" style={{ background: `linear-gradient(to left, transparent, ${G_FAINT})` }} />
          </div>
        </div>

        {/* ══ 内容区 ══ */}
        <div className="flex-1 px-5 pb-12">

          {/* 加载中 */}
          {view === "loading" && <LoadingView />}

          {/* 结果页 */}
          {view === "result" && result && (
            result.type === "single"
              ? <SingleBaziResultView result={result.data} onBack={handleBack} onStartDouble={handleStartDouble} />
              : <DoubleBaziResultView result={result.data} onBack={handleBack} />
          )}

          {/* 表单 */}
          {view === "form" && (
            <div
              className="animate-fade-in-up"
              style={{
                display: "flex", flexDirection: "column", gap: "0",
                background: BG_CARD,
                borderRadius: "20px",
                border: `1px solid ${BORDER_CLR}`,
                boxShadow: "0 4px 32px rgba(46,41,91,0.08)",
                padding: "0 0 8px 0",
                overflow: "hidden",
              }}
            >

              {/* 双人合盘 Tab */}
              {mode === "couple" && (
                <div
                  className="flex mx-5 mb-4"
                  style={{
                    background: "#F0EBF8",
                    borderRadius: "12px",
                    padding: "4px",
                    gap: "4px",
                  }}
                >
                  {(["第一位（TA）", "第二位（TA）"] as const).map((label, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActivePerson(idx as 0 | 1)}
                      className="flex-1 transition-all duration-200"
                      style={{
                        padding: "0.5rem 0",
                        fontFamily: SANS,
                        fontSize: "0.875rem",
                        fontWeight: activePerson === idx ? 600 : 400,
                        color: activePerson === idx ? GOLD : MUTED_CLR,
                        background: activePerson === idx ? BG_CARD : "transparent",
                        borderRadius: "9px",
                        border: "none",
                        boxShadow: activePerson === idx ? "0 1px 6px rgba(46,41,91,0.1)" : "none",
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}

              {/* ── 表单主体 ── */}
              {/* 顶部装饰角 */}
              <div className="relative" style={{ paddingTop: "0.75rem" }}>
                <div className="absolute top-0 left-0 w-5 h-5"
                  style={{ borderTop: `1px solid ${G_MID}`, borderLeft: `1px solid ${G_MID}` }} />
                <div className="absolute top-0 right-0 w-5 h-5"
                  style={{ borderTop: `1px solid ${G_MID}`, borderRight: `1px solid ${G_MID}` }} />

                <div style={{ padding: "0.5rem 0.25rem 0" }}>
                  <PersonFormPanel
                    form={forms[mode === "single" ? 0 : activePerson]}
                    onChange={(patch) => updateForm(mode === "single" ? 0 : activePerson, patch)}
                  />
                </div>

                {/* 底部装饰角 */}
                <div style={{ paddingBottom: "0.75rem", position: "relative" }}>
                  <div className="absolute bottom-0 left-0 w-5 h-5"
                    style={{ borderBottom: `1px solid ${G_MID}`, borderLeft: `1px solid ${G_MID}` }} />
                  <div className="absolute bottom-0 right-0 w-5 h-5"
                    style={{ borderBottom: `1px solid ${G_MID}`, borderRight: `1px solid ${G_MID}` }} />
                </div>
              </div>

              {/* ── 模式切换 ── */}
              <div className="mx-5 mt-2 mb-1">
                <div
                  className="flex p-1 gap-1"
                  style={{
                    background: "#F0EBF8",
                    borderRadius: "14px",
                  }}
                >
                  {(["single", "couple"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => { setMode(m); setActivePerson(0); }}
                      className="flex-1 flex items-center justify-center gap-1.5 transition-all duration-200 active:scale-[0.97]"
                      style={{
                        padding: "0.625rem 0",
                        background: mode === m ? BG_CARD : "transparent",
                        color: mode === m ? GOLD : MUTED_CLR,
                        fontFamily: SANS,
                        fontSize: "0.875rem",
                        fontWeight: mode === m ? 600 : 400,
                        borderRadius: "11px",
                        boxShadow: mode === m ? "0 2px 8px rgba(46,41,91,0.1)" : "none",
                        border: "none",
                        transition: "all 0.2s",
                      }}
                    >
                      {m === "single" ? (
                        <>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
                          </svg>
                          单人排盘
                        </>
                      ) : (
                        <>
                          <svg width="15" height="13" viewBox="0 0 28 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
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

              {/* ── 立即排盘 ── */}
              <button
                type="button"
                onClick={handleSubmit}
                className="mx-5 mt-4 w-auto flex items-center justify-center gap-2.5 transition-all duration-200 active:scale-[0.98]"
                style={{
                  padding: "1rem 0",
                  background: `linear-gradient(135deg, ${GOLD} 0%, ${GOLD_LIGHT} 100%)`,
                  color: "#FFFFFF",
                  fontFamily: SANS,
                  fontSize: "1.0625rem",
                  fontWeight: 700,
                  letterSpacing: "0.25em",
                  border: "none",
                  borderRadius: "16px",
                  boxShadow: `0 4px 20px rgba(217,164,65,0.4), 0 2px 8px rgba(217,164,65,0.2)`,
                }}
              >
                {/* 太极小图标 */}
                <svg width="18" height="18" viewBox="0 0 100 100" fill="none">
                  <circle cx="50" cy="50" r="44" stroke="rgba(255,255,255,0.4)" strokeWidth="2"/>
                  <path d="M50 6 A44 44 0 0 1 50 94 A22 22 0 0 1 50 50 A22 22 0 0 0 50 6Z" fill="rgba(255,255,255,0.2)"/>
                  <circle cx="50" cy="28" r="11" fill="rgba(255,255,255,0.25)"/>
                  <circle cx="50" cy="72" r="11" fill="rgba(255,255,255,0.1)"/>
                  <circle cx="50" cy="28" r="4" fill="rgba(255,255,255,0.7)"/>
                  <circle cx="50" cy="72" r="4" fill="rgba(255,255,255,0.3)"/>
                </svg>
                立即排盘
              </button>

              {/* 隐私提示 */}
              <div className="mx-5 mt-4 mb-2 flex items-start gap-2">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={MUTED_CLR} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ marginTop: "0.125rem", flexShrink: 0 }}>
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                </svg>
                <p style={{ fontFamily: SANS, fontSize: "0.6875rem", color: MUTED_CLR, lineHeight: 1.6 }}>
                  您的信息仅用于八字排盘分析，不会存储或泄露给任何第三方。
                </p>
              </div>

            </div>
          )}
        </div>
      </div>
    </div>
  );
}
