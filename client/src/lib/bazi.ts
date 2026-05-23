/*
 * 八字排盘算法库
 * 支持公历转干支、五行分析、大运流年推算
 */

// ─── 基础数据 ─────────────────────────────────────────────────────────────────

export const TIAN_GAN = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
export const DI_ZHI = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

export const WU_XING_MAP: Record<string, string> = {
  甲: "木", 乙: "木",
  丙: "火", 丁: "火",
  戊: "土", 己: "土",
  庚: "金", 辛: "金",
  壬: "水", 癸: "水",
  子: "水", 亥: "水",
  寅: "木", 卯: "木",
  巳: "火", 午: "火",
  辰: "土", 戌: "土", 丑: "土", 未: "土",
  申: "金", 酉: "金",
};

export const WU_XING_COLOR: Record<string, string> = {
  木: "#4ade80",
  火: "#f87171",
  土: "#fbbf24",
  金: "#e5e7eb",
  水: "#60a5fa",
};

export const WU_XING_BG: Record<string, string> = {
  木: "rgba(74,222,128,0.15)",
  火: "rgba(248,113,113,0.15)",
  土: "rgba(251,191,36,0.15)",
  金: "rgba(229,231,235,0.15)",
  水: "rgba(96,165,250,0.15)",
};

// 地支藏干
export const DI_ZHI_CANG_GAN: Record<string, string[]> = {
  子: ["癸"], 丑: ["己", "癸", "辛"], 寅: ["甲", "丙", "戊"],
  卯: ["乙"], 辰: ["戊", "乙", "癸"], 巳: ["丙", "庚", "戊"],
  午: ["丁", "己"], 未: ["己", "丁", "乙"], 申: ["庚", "壬", "戊"],
  酉: ["辛"], 戌: ["戊", "辛", "丁"], 亥: ["壬", "甲"],
};

// 十神
export const SHI_SHEN_MAP: Record<string, Record<string, string>> = {
  甲: { 甲: "比肩", 乙: "劫财", 丙: "食神", 丁: "伤官", 戊: "偏财", 己: "正财", 庚: "七杀", 辛: "正官", 壬: "偏印", 癸: "正印" },
  乙: { 乙: "比肩", 甲: "劫财", 丁: "食神", 丙: "伤官", 己: "偏财", 戊: "正财", 辛: "七杀", 庚: "正官", 癸: "偏印", 壬: "正印" },
  丙: { 丙: "比肩", 丁: "劫财", 戊: "食神", 己: "伤官", 庚: "偏财", 辛: "正财", 壬: "七杀", 癸: "正官", 甲: "偏印", 乙: "正印" },
  丁: { 丁: "比肩", 丙: "劫财", 己: "食神", 戊: "伤官", 辛: "偏财", 庚: "正财", 癸: "七杀", 壬: "正官", 乙: "偏印", 甲: "正印" },
  戊: { 戊: "比肩", 己: "劫财", 庚: "食神", 辛: "伤官", 壬: "偏财", 癸: "正财", 甲: "七杀", 乙: "正官", 丙: "偏印", 丁: "正印" },
  己: { 己: "比肩", 戊: "劫财", 辛: "食神", 庚: "伤官", 癸: "偏财", 壬: "正财", 乙: "七杀", 甲: "正官", 丁: "偏印", 丙: "正印" },
  庚: { 庚: "比肩", 辛: "劫财", 壬: "食神", 癸: "伤官", 甲: "偏财", 乙: "正财", 丙: "七杀", 丁: "正官", 戊: "偏印", 己: "正印" },
  辛: { 辛: "比肩", 庚: "劫财", 癸: "食神", 壬: "伤官", 乙: "偏财", 甲: "正财", 丁: "七杀", 丙: "正官", 己: "偏印", 戊: "正印" },
  壬: { 壬: "比肩", 癸: "劫财", 甲: "食神", 乙: "伤官", 丙: "偏财", 丁: "正财", 戊: "七杀", 己: "正官", 庚: "偏印", 辛: "正印" },
  癸: { 癸: "比肩", 壬: "劫财", 乙: "食神", 甲: "伤官", 丁: "偏财", 丙: "正财", 己: "七杀", 戊: "正官", 辛: "偏印", 庚: "正印" },
};

// 节气（简化版，用于月柱计算）
const JIEQI_MONTHS = [
  { month: 1, day: 6, gz: 0 },   // 小寒 -> 丑月
  { month: 2, day: 4, gz: 1 },   // 立春 -> 寅月
  { month: 3, day: 6, gz: 2 },   // 惊蛰 -> 卯月
  { month: 4, day: 5, gz: 3 },   // 清明 -> 辰月
  { month: 5, day: 6, gz: 4 },   // 立夏 -> 巳月
  { month: 6, day: 6, gz: 5 },   // 芒种 -> 午月
  { month: 7, day: 7, gz: 6 },   // 小暑 -> 未月
  { month: 8, day: 7, gz: 7 },   // 立秋 -> 申月
  { month: 9, day: 8, gz: 8 },   // 白露 -> 酉月
  { month: 10, day: 8, gz: 9 },  // 寒露 -> 戌月
  { month: 11, day: 7, gz: 10 }, // 立冬 -> 亥月
  { month: 12, day: 7, gz: 11 }, // 大雪 -> 子月
];

// ─── 年柱计算 ─────────────────────────────────────────────────────────────────

export function getYearGanZhi(year: number): { gan: string; zhi: string } {
  // 以1984年甲子年为基准
  const base = 1984;
  const diff = year - base;
  const ganIdx = ((diff % 10) + 10) % 10;
  const zhiIdx = ((diff % 12) + 12) % 12;
  return { gan: TIAN_GAN[ganIdx], zhi: DI_ZHI[zhiIdx] };
}

// ─── 月柱计算（简化节气） ─────────────────────────────────────────────────────

export function getMonthGanZhi(year: number, month: number, day: number): { gan: string; zhi: string } {
  // 确定月支索引（0=寅月=2月立春后）
  let monthIdx = 0;
  for (let i = JIEQI_MONTHS.length - 1; i >= 0; i--) {
    const jq = JIEQI_MONTHS[i];
    if (month > jq.month || (month === jq.month && day >= jq.day)) {
      monthIdx = jq.gz;
      break;
    }
  }
  // 月干 = (年干序号 % 5) * 2 + 月支序号 % 10
  const yearGanIdx = TIAN_GAN.indexOf(getYearGanZhi(year).gan);
  const ganBase = (Math.floor(yearGanIdx / 2) * 2 + 2) % 10;
  const ganIdx = (ganBase + monthIdx) % 10;
  return { gan: TIAN_GAN[ganIdx], zhi: DI_ZHI[(monthIdx + 2) % 12] };
}

// ─── 日柱计算 ─────────────────────────────────────────────────────────────────

export function getDayGanZhi(year: number, month: number, day: number): { gan: string; zhi: string } {
  // 使用蔡勒公式变体计算日干支
  // 以1900年1月1日为甲戌日（干支序号=10）
  const base = new Date(1900, 0, 1);
  const target = new Date(year, month - 1, day);
  const diffDays = Math.floor((target.getTime() - base.getTime()) / 86400000);
  const ganIdx = ((diffDays + 10) % 10 + 10) % 10;
  const zhiIdx = ((diffDays + 10) % 12 + 12) % 12;
  return { gan: TIAN_GAN[ganIdx], zhi: DI_ZHI[zhiIdx] };
}

// ─── 时柱计算 ─────────────────────────────────────────────────────────────────

export function getHourGanZhi(dayGan: string, hour: number): { gan: string; zhi: string } {
  // 时支：子时=23-1，丑时=1-3，...
  const zhiIdx = Math.floor(((hour + 1) % 24) / 2);
  const dayGanIdx = TIAN_GAN.indexOf(dayGan);
  const ganBase = (Math.floor(dayGanIdx / 2) * 2) % 10;
  const ganIdx = (ganBase + zhiIdx) % 10;
  return { gan: TIAN_GAN[ganIdx], zhi: DI_ZHI[zhiIdx] };
}

// ─── 五行统计 ─────────────────────────────────────────────────────────────────

export interface WuXingCount {
  木: number; 火: number; 土: number; 金: number; 水: number;
}

export function calcWuXing(pillars: Array<{ gan: string; zhi: string }>): WuXingCount {
  const count: WuXingCount = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
  for (const p of pillars) {
    const ganWx = WU_XING_MAP[p.gan];
    if (ganWx) count[ganWx as keyof WuXingCount]++;
    const zhiWx = WU_XING_MAP[p.zhi];
    if (zhiWx) count[zhiWx as keyof WuXingCount]++;
    // 藏干
    const cang = DI_ZHI_CANG_GAN[p.zhi] ?? [];
    for (const cg of cang) {
      const cgWx = WU_XING_MAP[cg];
      if (cgWx) count[cgWx as keyof WuXingCount] += 0.5;
    }
  }
  return count;
}

// ─── 大运计算 ─────────────────────────────────────────────────────────────────

export interface DaYun {
  startAge: number;
  gan: string;
  zhi: string;
  label: string;
}

export function calcDaYun(
  gender: "male" | "female",
  yearGan: string,
  monthGanZhi: { gan: string; zhi: string },
  birthYear: number,
  birthMonth: number,
  birthDay: number
): DaYun[] {
  // 阳年男命、阴年女命顺排；阴年男命、阳年女命逆排
  const yearGanIdx = TIAN_GAN.indexOf(yearGan);
  const isYang = yearGanIdx % 2 === 0; // 甲丙戊庚壬为阳
  const forward = (isYang && gender === "male") || (!isYang && gender === "female");

  // 起运年龄（简化：以3天为1年，计算到下一个节气的天数）
  // 简化处理：固定起运岁数为3岁，每10年一步
  const startAge = 3;

  const monthZhiIdx = DI_ZHI.indexOf(monthGanZhi.zhi);
  const monthGanIdx = TIAN_GAN.indexOf(monthGanZhi.gan);

  const result: DaYun[] = [];
  for (let i = 1; i <= 8; i++) {
    const step = forward ? i : -i;
    const ganIdx = ((monthGanIdx + step) % 10 + 10) % 10;
    const zhiIdx = ((monthZhiIdx + step) % 12 + 12) % 12;
    result.push({
      startAge: startAge + (i - 1) * 10,
      gan: TIAN_GAN[ganIdx],
      zhi: DI_ZHI[zhiIdx],
      label: `${startAge + (i - 1) * 10}岁`,
    });
  }
  return result;
}

// ─── 主排盘函数 ───────────────────────────────────────────────────────────────

export interface BaziResult {
  name: string;
  gender: "male" | "female";
  birthStr: string;
  year: { gan: string; zhi: string };
  month: { gan: string; zhi: string };
  day: { gan: string; zhi: string };
  hour: { gan: string; zhi: string };
  wuXing: WuXingCount;
  daYun: DaYun[];
  riZhu: string; // 日主（日柱天干）
  shiShen: Record<string, string>; // 各柱十神
}

export function calcBazi(
  name: string,
  gender: "male" | "female",
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number
): BaziResult {
  const yearGZ = getYearGanZhi(year);
  const monthGZ = getMonthGanZhi(year, month, day);
  const dayGZ = getDayGanZhi(year, month, day);
  const hourGZ = getHourGanZhi(dayGZ.gan, hour);

  const pillars = [yearGZ, monthGZ, dayGZ, hourGZ];
  const wuXing = calcWuXing(pillars);
  const daYun = calcDaYun(gender, yearGZ.gan, monthGZ, year, month, day);

  // 十神（以日主为基准）
  const riZhu = dayGZ.gan;
  const shiShen: Record<string, string> = {};
  for (const p of pillars) {
    shiShen[p.gan] = SHI_SHEN_MAP[riZhu]?.[p.gan] ?? "";
    shiShen[p.zhi] = SHI_SHEN_MAP[riZhu]?.[DI_ZHI_CANG_GAN[p.zhi]?.[0] ?? ""] ?? "";
  }

  const birthStr = `${year}年${month}月${day}日 ${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;

  return { name, gender, birthStr, year: yearGZ, month: monthGZ, day: dayGZ, hour: hourGZ, wuXing, daYun, riZhu, shiShen };
}
