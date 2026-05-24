/*
 * WheelPicker — 自定义页内滚轮选择器
 * 墨金风格，支持触摸/鼠标拖拽，完全在页面内完成选择，无系统弹窗
 */

import { useRef, useEffect, useCallback, useState } from "react";
import { provinces, getCities, getDistricts } from "@/lib/regionData";

const ITEM_HEIGHT = 32; // px
const VISIBLE_COUNT = 3; // 可见行数（奇数，中间为选中项）

interface WheelPickerProps {
  options: string[];
  value: string;
  onChange: (val: string) => void;
  label?: string;
  unit?: string;
  /** 自定义显示文本（默认直接显示 value） */
  formatLabel?: (val: string) => string;
}

export function WheelPicker({ options, value, onChange, label, unit, formatLabel }: WheelPickerProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const isDragging = useRef(false);
  const startY = useRef(0);
  const startScrollTop = useRef(0);
  const animFrame = useRef<number>(0);
  const snapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isActive, setIsActive] = useState(false);

  const selectedIdx = options.indexOf(value);
  const currentIdx = selectedIdx >= 0 ? selectedIdx : 0;

  // 滚动到指定索引（平滑）
  const scrollToIdx = useCallback((idx: number, smooth = true) => {
    const el = listRef.current;
    if (!el) return;
    const target = idx * ITEM_HEIGHT;
    if (smooth) {
      el.scrollTo({ top: target, behavior: "smooth" });
    } else {
      el.scrollTop = target;
    }
  }, []);

  // 初始化滚动位置
  useEffect(() => {
    scrollToIdx(currentIdx, false);
  }, [currentIdx, scrollToIdx]);

  // 滚动结束后对齐到最近的选项
  const snapToNearest = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const rawIdx = el.scrollTop / ITEM_HEIGHT;
    const snappedIdx = Math.round(rawIdx);
    const clampedIdx = Math.max(0, Math.min(options.length - 1, snappedIdx));
    scrollToIdx(clampedIdx);
    onChange(options[clampedIdx]);
  }, [options, onChange, scrollToIdx]);

  // 原生滚动事件
  const handleScroll = useCallback(() => {
    if (isDragging.current) return;
    if (snapTimer.current) clearTimeout(snapTimer.current);
    snapTimer.current = setTimeout(snapToNearest, 150);
  }, [snapToNearest]);

  // 鼠标/触摸拖拽
  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    isDragging.current = true;
    setIsActive(true);
    startY.current = e.clientY;
    startScrollTop.current = listRef.current?.scrollTop ?? 0;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }, []);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!isDragging.current) return;
    const el = listRef.current;
    if (!el) return;
    const dy = startY.current - e.clientY;
    el.scrollTop = startScrollTop.current + dy;
  }, []);

  const handlePointerUp = useCallback(() => {
    if (!isDragging.current) return;
    isDragging.current = false;
    setIsActive(false);
    snapToNearest();
  }, [snapToNearest]);

  // 点击某项直接选中
  const handleItemClick = useCallback((idx: number) => {
    scrollToIdx(idx);
    onChange(options[idx]);
  }, [options, onChange, scrollToIdx]);

  const containerHeight = ITEM_HEIGHT * VISIBLE_COUNT;
  const paddingItems = Math.floor(VISIBLE_COUNT / 2);

  return (
    <div className="flex flex-col items-center gap-1 flex-1 select-none">
      {label && (
        <span className="text-xs label-gold mb-0.5">{label}</span>
      )}
      <div
        className="relative overflow-hidden rounded-lg"
        style={{
          height: containerHeight,
          width: "100%",
          background: isActive ? "rgba(200,168,75,0.06)" : "rgba(255,255,255,0.03)",
          border: `1px solid ${isActive ? "rgba(200,168,75,0.5)" : "rgba(200,168,75,0.2)"}`,
          transition: "border-color 0.2s, background 0.2s",
        }}
      >
        {/* 上下渐变遮罩 */}
        <div
          className="absolute inset-x-0 top-0 z-10 pointer-events-none"
          style={{
            height: ITEM_HEIGHT * paddingItems,
            background: "linear-gradient(to bottom, rgba(5,5,8,0.88) 0%, rgba(5,5,8,0.2) 100%)",
          }}
        />
        <div
          className="absolute inset-x-0 bottom-0 z-10 pointer-events-none"
          style={{
            height: ITEM_HEIGHT * paddingItems,
            background: "linear-gradient(to top, rgba(5,5,8,0.88) 0%, rgba(5,5,8,0.2) 100%)",
          }}
        />

        {/* 选中高亮条 */}
        <div
          className="absolute inset-x-0 z-10 pointer-events-none"
          style={{
            top: ITEM_HEIGHT * paddingItems,
            height: ITEM_HEIGHT,
            background: "rgba(200,168,75,0.1)",
            borderTop: "1px solid rgba(200,168,75,0.35)",
            borderBottom: "1px solid rgba(200,168,75,0.35)",
          }}
        />

        {/* 滚动列表 */}
        <div
          ref={listRef}
          className="absolute inset-0 overflow-y-scroll"
          style={{
            scrollbarWidth: "none" as const,
            msOverflowStyle: "none" as const,
            WebkitOverflowScrolling: "touch",
          } as React.CSSProperties}
          onScroll={handleScroll}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          {/* 顶部填充 */}
          {Array.from({ length: paddingItems }).map((_, i) => (
            <div key={`top-${i}`} style={{ height: ITEM_HEIGHT }} />
          ))}

          {/* 选项列表 */}
          {options.map((opt, idx) => {
            const distance = Math.abs(idx - currentIdx);
            const isSelected = idx === currentIdx;
            return (
              <div
                key={opt}
                onClick={() => handleItemClick(idx)}
                className="flex items-center justify-center cursor-pointer transition-all duration-150"
                style={{
                  height: ITEM_HEIGHT,
                  color: isSelected ? "#f0d080" : distance === 1 ? "rgba(200,168,75,0.55)" : "rgba(200,168,75,0.25)",
                  fontSize: isSelected ? "15px" : distance === 1 ? "13px" : "12px",
                  fontWeight: isSelected ? 600 : 400,
                  fontFamily: "'Noto Serif SC', serif",
                  transform: `scale(${isSelected ? 1 : distance === 1 ? 0.92 : 0.85})`,
                }}
              >
                {formatLabel ? formatLabel(opt) : opt}{unit && isSelected ? unit : ""}
              </div>
            );
          })}

          {/* 底部填充 */}
          {Array.from({ length: paddingItems }).map((_, i) => (
            <div key={`bot-${i}`} style={{ height: ITEM_HEIGHT }} />
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── 三级联动出生地选择器 ────────────────────────────────────────────────────────

interface RegionPickerProps {
  value: { province: string; city: string; district: string };
  onChange: (val: { province: string; city: string; district: string }) => void;
}

export function RegionPicker({ value, onChange }: RegionPickerProps) {
  const [step, setStep] = useState<'province' | 'city' | 'district' | null>(null);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const cities = value.province ? getCities(value.province) : [];
  const districts = value.province && value.city ? getDistricts(value.province, value.city) : [];

  // 点击外部关闭
  useEffect(() => {
    if (!step) return;
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setStep(null);
        setSearch("");
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [step]);

  const openStep = (s: 'province' | 'city' | 'district') => {
    setStep(step === s ? null : s);
    setSearch("");
  };

  const selectProvince = (p: string) => {
    const firstCity = getCities(p)[0] || "";
    const firstDistrict = firstCity ? getDistricts(p, firstCity)[0] || "" : "";
    onChange({ province: p, city: firstCity, district: firstDistrict });
    setStep('city');
    setSearch("");
  };

  const selectCity = (c: string) => {
    const firstDistrict = getDistricts(value.province, c)[0] || "";
    onChange({ ...value, city: c, district: firstDistrict });
    setStep('district');
    setSearch("");
  };

  const selectDistrict = (d: string) => {
    onChange({ ...value, district: d });
    setStep(null);
    setSearch("");
  };

  const getFilteredList = () => {
    if (step === 'province') return provinces.filter(p => p.includes(search));
    if (step === 'city') return cities.filter(c => c.includes(search));
    if (step === 'district') return districts.filter(d => d.includes(search));
    return [];
  };

  const getPlaceholder = () => {
    if (step === 'province') return "搜索省份...";
    if (step === 'city') return "搜索城市...";
    if (step === 'district') return "搜索区县...";
    return "";
  };

  const handleSelect = (item: string) => {
    if (step === 'province') selectProvince(item);
    else if (step === 'city') selectCity(item);
    else if (step === 'district') selectDistrict(item);
  };

  const getSelectedForStep = (s: 'province' | 'city' | 'district') => {
    if (s === 'province') return value.province;
    if (s === 'city') return value.city;
    return value.district;
  };

  const btnStyle = (active: boolean, hasValue: boolean) => ({
    flex: 1,
    padding: '8px 6px',
    background: active ? 'rgba(200,168,75,0.12)' : 'rgba(255,255,255,0.03)',
    border: `1px solid ${active ? 'rgba(200,168,75,0.7)' : 'rgba(200,168,75,0.25)'}`,
    borderRadius: '6px',
    color: hasValue ? 'rgba(240,208,128,0.9)' : 'rgba(200,168,75,0.35)',
    fontSize: '12px',
    fontFamily: "'Noto Serif SC', serif",
    cursor: 'pointer',
    transition: 'all 0.2s',
    textAlign: 'center' as const,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap' as const,
  });

  return (
    <div className="relative" ref={containerRef}>
      {/* 三个按钮并排 */}
      <div className="flex gap-1.5">
        {(['province', 'city', 'district'] as const).map((s) => {
          const labels = { province: '省份', city: '城市', district: '区县' };
          const val = getSelectedForStep(s);
          const disabled = s === 'city' && !value.province || s === 'district' && !value.city;
          return (
            <button
              key={s}
              type="button"
              onClick={() => !disabled && openStep(s)}
              style={{
                ...btnStyle(step === s, !!val),
                opacity: disabled ? 0.35 : 1,
                cursor: disabled ? 'not-allowed' : 'pointer',
              }}
            >
              {val || labels[s]}
            </button>
          );
        })}
      </div>

      {/* 下拉列表 */}
      {step && (
        <div
          className="absolute left-0 right-0 z-50 rounded-lg overflow-hidden"
          style={{
            bottom: 'calc(100% + 4px)',
            background: 'rgba(14,12,8,0.97)',
            border: '1px solid rgba(200,168,75,0.35)',
            boxShadow: '0 -8px 32px rgba(0,0,0,0.6)',
          }}
        >
          <div className="px-3 py-2" style={{ borderBottom: '1px solid rgba(200,168,75,0.15)' }}>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={getPlaceholder()}
              className="w-full bg-transparent text-sm outline-none"
              style={{ color: 'rgba(240,208,128,0.8)', caretColor: '#c8a84b' }}
              autoFocus
            />
          </div>
          <div className="overflow-y-auto" style={{ maxHeight: '200px' }}>
            {getFilteredList().length === 0 ? (
              <div className="px-3 py-3 text-xs text-center" style={{ color: 'rgba(200,168,75,0.4)' }}>无匹配结果</div>
            ) : (
              getFilteredList().map((item) => {
                const isSelected = item === getSelectedForStep(step);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => handleSelect(item)}
                    className="w-full text-left px-3 py-2.5 text-sm transition-colors duration-150"
                    style={{
                      color: isSelected ? '#f0d080' : 'rgba(200,168,75,0.65)',
                      background: isSelected ? 'rgba(200,168,75,0.12)' : 'transparent',
                      fontFamily: "'Noto Serif SC', serif",
                    }}
                    onMouseEnter={(e) => { if (!isSelected) (e.currentTarget as HTMLElement).style.background = 'rgba(200,168,75,0.06)'; }}
                    onMouseLeave={(e) => { if (!isSelected) (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
                  >
                    {item}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── 组合选择器：出生地（可搜索列表，保留向后兼容） ─────────────────────────────

interface ListPickerProps {
  options: string[];
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}

export function ListPicker({ options, value, onChange, placeholder }: ListPickerProps) {
  // (kept for backward compat)
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const filtered = options.filter((o) => o.includes(search));

  // 点击外部关闭
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch("");
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  return (
    <div className="relative" ref={containerRef}>
      {/* 触发按钮 */}
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-3 py-2.5 rounded text-sm transition-all duration-200"
        style={{
          background: open ? "rgba(200,168,75,0.08)" : "rgba(255,255,255,0.04)",
          border: `1px solid ${open ? "rgba(200,168,75,0.6)" : "rgba(200,168,75,0.3)"}`,
          color: value ? "rgba(240,208,128,0.9)" : "rgba(200,168,75,0.35)",
        }}
      >
        <span>{value || placeholder || "请选择"}</span>
        <svg
          width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="rgba(200,168,75,0.6)"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
          style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.2s" }}
        >
          <polyline points="6 9 12 15 18 9"/>
        </svg>
      </button>

        {/* 下拉列表（页内展开，不弹窗，向上展开） */}
        {open && (
          <div
            className="absolute left-0 right-0 z-50 rounded-lg overflow-hidden animate-fade-in"
            style={{
              bottom: "calc(100% + 4px)",
              background: "rgba(14,12,8,0.97)",
              border: "1px solid rgba(200,168,75,0.35)",
              boxShadow: "0 -8px 32px rgba(0,0,0,0.6)",
            }}
        >
          {/* 搜索框 */}
          <div className="px-3 py-2" style={{ borderBottom: "1px solid rgba(200,168,75,0.15)" }}>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索省份..."
              className="w-full bg-transparent text-sm outline-none"
              style={{ color: "rgba(240,208,128,0.8)", caretColor: "#c8a84b" }}
              autoFocus
            />
          </div>
          {/* 列表 */}
          <div className="overflow-y-auto" style={{ maxHeight: "200px" }}>
            {filtered.length === 0 ? (
              <div className="px-3 py-3 text-xs text-center" style={{ color: "rgba(200,168,75,0.4)" }}>无匹配结果</div>
            ) : (
              filtered.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => { onChange(opt); setOpen(false); setSearch(""); }}
                  className="w-full text-left px-3 py-2.5 text-sm transition-colors duration-150"
                  style={{
                    color: opt === value ? "#f0d080" : "rgba(200,168,75,0.65)",
                    background: opt === value ? "rgba(200,168,75,0.12)" : "transparent",
                  }}
                  onMouseEnter={(e) => { if (opt !== value) (e.target as HTMLElement).style.background = "rgba(200,168,75,0.06)"; }}
                  onMouseLeave={(e) => { if (opt !== value) (e.target as HTMLElement).style.background = "transparent"; }}
                >
                  {opt}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
