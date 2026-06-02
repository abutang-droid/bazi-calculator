/**
 * 农历静态数据查询模块（浏览器版）
 * 数据来源：lunar-data-v1.0.1（1900-2100年，QA Round 2 通过）
 * 策略：按年代按需 fetch，内存缓存，O(1) 查表
 */

export interface LunarRecord {
  date: string;
  lunar_year: number;
  lunar_month: number;
  lunar_day: number;
  is_leap: boolean;
  year_ganzhi: string;
  month_ganzhi: string;
  day_ganzhi: string;
  solar_term: string | null;
  weekday: number;
}

// ── CDN 路径映射（manus-storage 永久 URL）──────────────────────────────────
// v2: 使用 lunar-javascript 重新生成，修复月柱/日柱错误
const DECADE_URLS: Record<string, string> = {
  '1900s': '/manus-storage/data_1900s_8987235d.json',
  '1910s': '/manus-storage/data_1910s_6279925c.json',
  '1920s': '/manus-storage/data_1920s_3275a4d2.json',
  '1930s': '/manus-storage/data_1930s_edbde05f.json',
  '1940s': '/manus-storage/data_1940s_0db1a3c7.json',
  '1950s': '/manus-storage/data_1950s_c2caf578.json',
  '1960s': '/manus-storage/data_1960s_7b72e69a.json',
  '1970s': '/manus-storage/data_1970s_2b210969.json',
  '1980s': '/manus-storage/data_1980s_ef4d1b0c.json',
  '1990s': '/manus-storage/data_1990s_2fe25b6b.json',
  '2000s': '/manus-storage/data_2000s_2a388234.json',
  '2010s': '/manus-storage/data_2010s_212b42b9.json',
  '2020s': '/manus-storage/data_2020s_cf1b0d05.json',
  '2030s': '/manus-storage/data_2030s_d61c1c16.json',
  '2040s': '/manus-storage/data_2040s_d1ee3c91.json',
  '2050s': '/manus-storage/data_2050s_a279288d.json',
  '2060s': '/manus-storage/data_2060s_ce9ef85b.json',
  '2070s': '/manus-storage/data_2070s_0940ce79.json',
  '2080s': '/manus-storage/data_2080s_6fdb1fa1.json',
  '2090s': '/manus-storage/data_2090s_922406fa.json',
};

const START_YEAR = 1900;
const END_YEAR = 2100;

// 内存缓存：decadeKey -> Promise（防止并发重复 fetch）
const fetchCache = new Map<string, Promise<LunarRecord[]>>();
// 内存索引：dateStr -> LunarRecord（O(1) 查表）
const memoryIndex = new Map<string, LunarRecord>();

function getDecadeKey(year: number): string {
  if (year === 2100) return '2090s';
  const decade = Math.floor(year / 10) * 10;
  return `${decade}s`;
}

async function loadDecade(year: number): Promise<LunarRecord[]> {
  const key = getDecadeKey(year);
  if (fetchCache.has(key)) {
    return fetchCache.get(key)!;
  }
  const url = DECADE_URLS[key];
  if (!url) {
    console.warn(`lunarData: 未找到年代 ${key} 的数据 URL`);
    return [];
  }
  const promise = fetch(url)
    .then(r => r.json() as Promise<LunarRecord[]>)
    .then(records => {
      for (const rec of records) {
        memoryIndex.set(rec.date, rec);
      }
      return records;
    })
    .catch(err => {
      console.error(`lunarData: 加载 ${key} 失败`, err);
      fetchCache.delete(key); // 失败时清除，允许重试
      return [] as LunarRecord[];
    });
  fetchCache.set(key, promise);
  return promise;
}

/**
 * 查询指定公历日期的农历数据
 * @param dateStr "YYYY-MM-DD" 格式
 * @returns LunarRecord 或 null（超出范围 / 加载失败）
 */
export async function getLunarData(dateStr: string): Promise<LunarRecord | null> {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return null;
  const year = parseInt(match[1], 10);
  if (year < START_YEAR || year > END_YEAR) return null;

  // 已在索引中
  if (memoryIndex.has(dateStr)) return memoryIndex.get(dateStr)!;

  // 按需加载
  await loadDecade(year);
  return memoryIndex.get(dateStr) ?? null;
}

/**
 * 预加载指定年份所在年代的数据（可在排盘前调用）
 */
export function preloadDecade(year: number): void {
  loadDecade(year);
}

/**
 * 预加载常用年代（1950-2030）以提升首次排盘速度
 */
export function preloadCommonDecades(): void {
  for (let y = 1950; y <= 2030; y += 10) {
    loadDecade(y);
  }
}

/**
 * 计算时柱（根据日柱天干和出生小时）
 */
export function getShiZhu(dayGanzhi: string, hour: number): string {
  const TIAN_GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
  const DI_ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];

  const gan = dayGanzhi[0];
  const ganIdx = TIAN_GAN.indexOf(gan);
  if (ganIdx === -1) return '';

  // 时辰地支索引（子时=0，跨午夜）
  // 传统命理时辰划分：
  //   子时 00:00-01:00（早子）及 23:00 后属次日子时（晚子，仍用当日日柱）
  //   亥时 21:00-23:00（不含 23:00）
  // 因此 hour=23 时属亥时（zhiIdx=11），hour=0 时属子时（zhiIdx=0）
  let zhiIdx: number;
  if (hour === 0) {
    zhiIdx = 0; // 子时（早子，00:00-01:00）
  } else if (hour === 23) {
    zhiIdx = 11; // 亥时（21:00-23:00，23:00 整点仍归亥时）
  } else {
    zhiIdx = Math.floor((hour + 1) / 2);
  }

  // 甲己日起甲子，乙庚日起丙子，丙辛日起戊子，丁壬日起庚子，戊癸日起壬子
  const startGanIdx = (ganIdx % 5) * 2;
  const shiGanIdx = (startGanIdx + zhiIdx) % 10;

  return TIAN_GAN[shiGanIdx] + DI_ZHI[zhiIdx];
}

/**
 * 同步查询（仅在已缓存时有效，否则返回 null）
 */
export function getLunarDataSync(dateStr: string): LunarRecord | null {
  return memoryIndex.get(dateStr) ?? null;
}

/**
 * 查询某农历年是否有闰月，返回闰月的月份（0 表示无闰月）
 * 内部扫描该农历年对应公历年份范围内的已缓存数据
 * 如果数据尚未加载，则先加载再查询
 */
export async function getLeapMonthOfYear(lunarYear: number): Promise<number> {
  // 确保该年对应的公历年份数据已加载
  await loadDecade(lunarYear);
  await loadDecade(lunarYear + 1); // 农历年可能跨公历年

  const records = Array.from(memoryIndex.values());
  for (const rec of records) {
    if (rec.lunar_year === lunarYear && rec.is_leap) {
      return rec.lunar_month;
    }
  }
  return 0; // 无闰月
}

/**
 * 同步版查询某农历年的闰月（仅在数据已缓存时有效）
 */
export function getLeapMonthOfYearSync(lunarYear: number): number {
  const records = Array.from(memoryIndex.values());
  for (const rec of records) {
    if (rec.lunar_year === lunarYear && rec.is_leap) {
      return rec.lunar_month;
    }
  }
  return 0;
}
