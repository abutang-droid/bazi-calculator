/**
 * 八字排盘核心计算库 v2
 * 依赖 lunar-javascript（动态CDN加载）进行公历/农历转换及干支计算
 * 包含：五行藏干加权、身强弱分析、喜忌神、神煞、双人合盘评分
 */

// ==================== 基础数据 ====================
export const TIAN_GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
export const DI_ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];

export const WU_XING_MAP: Record<string, string> = {
  甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土', 己: '土',
  庚: '金', 辛: '金', 壬: '水', 癸: '水',
};

export const BRANCH_WU_XING: Record<string, string> = {
  子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火',
  午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水',
};

export const WU_XING_COLOR: Record<string, string> = {
  木: '#4ade80', 火: '#f87171', 土: '#fbbf24', 金: '#e2e8f0', 水: '#60a5fa',
};
export const WU_XING_BG: Record<string, string> = {
  木: 'rgba(74,222,128,0.12)', 火: 'rgba(248,113,113,0.12)', 土: 'rgba(251,191,36,0.12)',
  金: 'rgba(226,232,240,0.12)', 水: 'rgba(96,165,250,0.12)',
};

// 地支藏干（含权重）
export const ZANG_GAN_MAP: Record<string, Record<string, number>> = {
  子: { 癸: 1.0 },
  丑: { 己: 0.6, 癸: 0.3, 辛: 0.1 },
  寅: { 甲: 0.6, 丙: 0.3, 戊: 0.1 },
  卯: { 乙: 1.0 },
  辰: { 戊: 0.6, 乙: 0.3, 癸: 0.1 },
  巳: { 丙: 0.6, 戊: 0.3, 庚: 0.1 },
  午: { 丁: 0.7, 己: 0.3 },
  未: { 己: 0.6, 丁: 0.3, 乙: 0.1 },
  申: { 庚: 0.6, 壬: 0.3, 戊: 0.1 },
  酉: { 辛: 1.0 },
  戌: { 戊: 0.6, 辛: 0.3, 丁: 0.1 },
  亥: { 壬: 0.7, 甲: 0.3 },
};

// 地支藏干（仅主气，用于UI展示）
export const DI_ZHI_CANG_GAN: Record<string, string[]> = {
  子: ['癸'], 丑: ['己', '癸', '辛'], 寅: ['甲', '丙', '戊'],
  卯: ['乙'], 辰: ['戊', '乙', '癸'], 巳: ['丙', '庚', '戊'],
  午: ['丁', '己'], 未: ['己', '丁', '乙'], 申: ['庚', '壬', '戊'],
  酉: ['辛'], 戌: ['戊', '辛', '丁'], 亥: ['壬', '甲'],
};

export const SHI_SHEN_MAP: Record<string, Record<string, string>> = {
  甲: { 甲: '比肩', 乙: '劫财', 丙: '食神', 丁: '伤官', 戊: '偏财', 己: '正财', 庚: '七杀', 辛: '正官', 壬: '偏印', 癸: '正印' },
  乙: { 乙: '比肩', 甲: '劫财', 丁: '食神', 丙: '伤官', 己: '偏财', 戊: '正财', 辛: '七杀', 庚: '正官', 癸: '偏印', 壬: '正印' },
  丙: { 丙: '比肩', 丁: '劫财', 戊: '食神', 己: '伤官', 庚: '偏财', 辛: '正财', 壬: '七杀', 癸: '正官', 甲: '偏印', 乙: '正印' },
  丁: { 丁: '比肩', 丙: '劫财', 己: '食神', 戊: '伤官', 辛: '偏财', 庚: '正财', 癸: '七杀', 壬: '正官', 乙: '偏印', 甲: '正印' },
  戊: { 戊: '比肩', 己: '劫财', 庚: '食神', 辛: '伤官', 壬: '偏财', 癸: '正财', 甲: '七杀', 乙: '正官', 丙: '偏印', 丁: '正印' },
  己: { 己: '比肩', 戊: '劫财', 辛: '食神', 庚: '伤官', 癸: '偏财', 壬: '正财', 乙: '七杀', 甲: '正官', 丁: '偏印', 丙: '正印' },
  庚: { 庚: '比肩', 辛: '劫财', 壬: '食神', 癸: '伤官', 甲: '偏财', 乙: '正财', 丙: '七杀', 丁: '正官', 戊: '偏印', 己: '正印' },
  辛: { 辛: '比肩', 庚: '劫财', 癸: '食神', 壬: '伤官', 乙: '偏财', 甲: '正财', 丁: '七杀', 丙: '正官', 己: '偏印', 戊: '正印' },
  壬: { 壬: '比肩', 癸: '劫财', 甲: '食神', 乙: '伤官', 丙: '偏财', 丁: '正财', 戊: '七杀', 己: '正官', 庚: '偏印', 辛: '正印' },
  癸: { 癸: '比肩', 壬: '劫财', 乙: '食神', 甲: '伤官', 丁: '偏财', 丙: '正财', 己: '七杀', 戊: '正官', 辛: '偏印', 庚: '正印' },
};

// ==================== 类型定义 ====================
export interface Pillar {
  gan: string;
  zhi: string;
}

export interface WuXingCount {
  木: number; 火: number; 土: number; 金: number; 水: number;
}

export interface DaYun {
  startAge: number;
  gan: string;
  zhi: string;
  label: string;
}

export interface SingleBaziResult {
  name: string;
  gender: 'male' | 'female';
  birthStr: string;
  // 四柱
  year: Pillar;
  month: Pillar;
  day: Pillar;
  hour: Pillar;
  // 分析
  wuXing: WuXingCount;
  strength: string;
  favorable: string[];
  unfavorable: string[];
  daYun: DaYun[];
  shensha: Record<string, string[]>;
  shiShen: Record<string, string>;
  riZhu: string;
}

export interface DoubleBaziResult {
  person1: SingleBaziResult;
  person2: SingleBaziResult;
  score: number;
  rating: string;
}

// 兼容旧类型别名
export type BaziResult = SingleBaziResult;

// ==================== lunar-javascript 动态加载 ====================
let _lunarLoaded = false;
let _lunarPromise: Promise<boolean> | null = null;

export function loadLunarLib(): Promise<boolean> {
  if (_lunarLoaded) return Promise.resolve(true);
  if (_lunarPromise) return _lunarPromise;

  _lunarPromise = new Promise((resolve) => {
    const cdns = [
      'https://cdn.jsdelivr.net/npm/lunar-javascript@1.6.12/lunar.js',
      'https://unpkg.com/lunar-javascript@1.6.12/lunar.js',
    ];
    let idx = 0;
    function tryLoad() {
      if (idx >= cdns.length) { resolve(false); return; }
      const s = document.createElement('script');
      s.src = cdns[idx];
      s.onload = () => { _lunarLoaded = true; resolve(true); };
      s.onerror = () => { idx++; tryLoad(); };
      document.head.appendChild(s);
    }
    tryLoad();
  });

  return _lunarPromise;
}

export function isLunarLoaded(): boolean {
  return _lunarLoaded;
}

// ==================== 工具函数 ====================
function stemToWx(stem: string): keyof WuXingCount {
  return (WU_XING_MAP[stem] ?? '土') as keyof WuXingCount;
}

function branchToWx(branch: string): keyof WuXingCount {
  return (BRANCH_WU_XING[branch] ?? '土') as keyof WuXingCount;
}

function parsePillar(ganZhi: string): Pillar {
  return { gan: ganZhi[0], zhi: ganZhi[1] };
}

// ==================== 五行加权统计 ====================
function calcWuXingWeighted(pillars: { year: Pillar; month: Pillar; day: Pillar; hour: Pillar }): WuXingCount {
  const count: WuXingCount = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };

  for (const p of [pillars.year, pillars.month, pillars.day, pillars.hour]) {
    count[stemToWx(p.gan)] += 1.0;
    const hidden = ZANG_GAN_MAP[p.zhi];
    if (hidden) {
      for (const gan in hidden) {
        count[stemToWx(gan)] += hidden[gan];
      }
    }
  }

  return count;
}

// ==================== 身强弱分析 ====================
function analyzeStrength(
  pillars: { year: Pillar; month: Pillar; day: Pillar; hour: Pillar },
  wuXing: WuXingCount
): string {
  const rizhuWx = stemToWx(pillars.day.gan);
  let strength = 0;

  // 日支同五行
  if (branchToWx(pillars.day.zhi) === rizhuWx) strength += 2;

  // 月令
  const monthWx = branchToWx(pillars.month.zhi);
  if (monthWx === rizhuWx) {
    strength += 2;
  } else {
    const sheng: Record<string, keyof WuXingCount> = { 木: '水', 火: '木', 土: '火', 金: '土', 水: '金' };
    if (sheng[rizhuWx] === monthWx) strength += 1;
  }

  // 天干帮扶
  for (const stem of [pillars.year.gan, pillars.month.gan, pillars.hour.gan]) {
    if (stemToWx(stem) === rizhuWx) strength += 1;
  }

  strength += (wuXing[rizhuWx] ?? 0) * 0.5;

  if (strength >= 6) return '身强';
  if (strength >= 3) return '身中';
  return '身弱';
}

// ==================== 喜忌神 ====================
function determineFavorable(rizhu: string, strength: string): { favorable: string[]; unfavorable: string[] } {
  const wx = stemToWx(rizhu);
  const strongFav: Record<string, string[]> = {
    木: ['金', '土'], 火: ['水', '土'], 土: ['木', '水'], 金: ['火', '水'], 水: ['土', '木'],
  };
  const weakFav: Record<string, string[]> = {
    木: ['水', '木'], 火: ['木', '火'], 土: ['火', '土'], 金: ['土', '金'], 水: ['金', '水'],
  };
  const strongUnfav: Record<string, string[]> = {
    木: ['水', '木'], 火: ['木', '火'], 土: ['火', '土'], 金: ['土', '金'], 水: ['金', '水'],
  };
  const weakUnfav: Record<string, string[]> = {
    木: ['金', '土'], 火: ['水', '土'], 土: ['木', '水'], 金: ['火', '水'], 水: ['土', '木'],
  };

  if (strength === '身强') {
    return { favorable: strongFav[wx] ?? [], unfavorable: strongUnfav[wx] ?? [] };
  }
  return { favorable: weakFav[wx] ?? [], unfavorable: weakUnfav[wx] ?? [] };
}

// ==================== 神煞 ====================
function calcShensha(pillars: { year: Pillar; month: Pillar; day: Pillar; hour: Pillar }): Record<string, string[]> {
  const shensha: Record<string, string[]> = {};
  const dayGan = pillars.day.gan;
  const branches = [pillars.year.zhi, pillars.month.zhi, pillars.day.zhi, pillars.hour.zhi];

  const guiren: Record<string, string[]> = {
    甲: ['丑', '未'], 戊: ['丑', '未'], 乙: ['子', '申'], 己: ['子', '申'],
    丙: ['亥', '酉'], 丁: ['亥', '酉'], 壬: ['卯', '巳'], 癸: ['卯', '巳'],
    庚: ['寅', '午'], 辛: ['寅', '午'],
  };
  const guirenList = guiren[dayGan] ?? [];
  const guirenFound = branches.filter(b => guirenList.includes(b));
  if (guirenFound.length > 0) shensha['天乙贵人'] = guirenFound;

  const wenchang: Record<string, string> = {
    甲: '巳', 乙: '午', 丙: '申', 丁: '酉', 戊: '申', 己: '酉', 庚: '亥', 辛: '子', 壬: '寅', 癸: '卯',
  };
  if (wenchang[dayGan] && branches.includes(wenchang[dayGan])) {
    shensha['文昌贵人'] = [wenchang[dayGan]];
  }

  const yima: Record<string, string> = {
    申: '寅', 子: '寅', 辰: '寅', 寅: '申', 午: '申', 戌: '申',
    巳: '亥', 酉: '亥', 丑: '亥', 亥: '巳', 卯: '巳', 未: '巳',
  };
  const dayZhi = pillars.day.zhi;
  if (yima[dayZhi] && branches.includes(yima[dayZhi])) {
    shensha['驿马'] = [yima[dayZhi]];
  }

  return shensha;
}

// ==================== 十神 ====================
function calcShiShen(pillars: { year: Pillar; month: Pillar; day: Pillar; hour: Pillar }): Record<string, string> {
  const dayGan = pillars.day.gan;
  const map = SHI_SHEN_MAP[dayGan] ?? {};
  const result: Record<string, string> = {};
  const allGans = [
    pillars.year.gan, pillars.month.gan, pillars.hour.gan,
    ...Object.keys(ZANG_GAN_MAP[pillars.year.zhi] ?? {}),
    ...Object.keys(ZANG_GAN_MAP[pillars.month.zhi] ?? {}),
    ...Object.keys(ZANG_GAN_MAP[pillars.day.zhi] ?? {}),
    ...Object.keys(ZANG_GAN_MAP[pillars.hour.zhi] ?? {}),
  ];
  for (const gan of allGans) {
    if (map[gan]) result[gan] = map[gan];
  }
  return result;
}

// ==================== 大运计算 ====================
function calcDaYunNew(
  gender: 'male' | 'female',
  yearGan: string,
  monthPillar: Pillar,
  birthYear: number
): DaYun[] {
  const isYangYear = TIAN_GAN.indexOf(yearGan) % 2 === 0;
  const isForward = (gender === 'male' && isYangYear) || (gender === 'female' && !isYangYear);

  const startAge = 5;
  const monthGanIdx = TIAN_GAN.indexOf(monthPillar.gan);
  const monthZhiIdx = DI_ZHI.indexOf(monthPillar.zhi);

  const result: DaYun[] = [];
  for (let i = 0; i < 8; i++) {
    const step = isForward ? i + 1 : -(i + 1);
    const ganIdx = ((monthGanIdx + step) % 10 + 10) % 10;
    const zhiIdx = ((monthZhiIdx + step) % 12 + 12) % 12;
    const age = startAge + i * 10;
    result.push({
      startAge: age,
      gan: TIAN_GAN[ganIdx],
      zhi: DI_ZHI[zhiIdx],
      label: `${age}岁`,
    });
  }
  return result;
}

// ==================== 主计算函数 ====================
export interface PersonInput {
  name: string;
  gender: 'male' | 'female';
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  calendar: 'gregorian' | 'lunar';
  birthplace?: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const Solar: any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const Lunar: any;

export function calcSingleBazi(person: PersonInput): SingleBaziResult {
  const { name, gender, year, month, day, hour, minute, calendar } = person;

  // 使用 lunar-javascript 计算四柱
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let lunarObj: any;
  if (calendar === 'lunar') {
    lunarObj = Lunar.fromYmdHms(year, month, day, hour, minute, 0);
  } else {
    const solar = Solar.fromYmdHms(year, month, day, hour, minute, 0);
    lunarObj = solar.getLunar();
  }

  const pillars = {
    year: parsePillar(lunarObj.getYearInGanZhi()),
    month: parsePillar(lunarObj.getMonthInGanZhi()),
    day: parsePillar(lunarObj.getDayInGanZhi()),
    hour: parsePillar(lunarObj.getTimeInGanZhi()),
  };

  const wuXing = calcWuXingWeighted(pillars);
  const strength = analyzeStrength(pillars, wuXing);
  const { favorable, unfavorable } = determineFavorable(pillars.day.gan, strength);
  const daYun = calcDaYunNew(gender, pillars.year.gan, pillars.month, year);
  const shensha = calcShensha(pillars);
  const shiShen = calcShiShen(pillars);

  const calStr = calendar === 'lunar' ? '农历' : '公历';
  const birthStr = `${calStr} ${year}年${month}月${day}日 ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

  return {
    name,
    gender,
    birthStr,
    year: pillars.year,
    month: pillars.month,
    day: pillars.day,
    hour: pillars.hour,
    wuXing,
    strength,
    favorable,
    unfavorable,
    daYun,
    shensha,
    shiShen,
    riZhu: pillars.day.gan,
  };
}

export function calcDoubleBazi(person1: PersonInput, person2: PersonInput): DoubleBaziResult {
  const bazi1 = calcSingleBazi(person1);
  const bazi2 = calcSingleBazi(person2);

  let score = 70;

  // 五行互补评分
  const wuxingDiff =
    Math.abs(bazi1.wuXing.木 - bazi2.wuXing.木) +
    Math.abs(bazi1.wuXing.火 - bazi2.wuXing.火) +
    Math.abs(bazi1.wuXing.土 - bazi2.wuXing.土) +
    Math.abs(bazi1.wuXing.金 - bazi2.wuXing.金) +
    Math.abs(bazi1.wuXing.水 - bazi2.wuXing.水);
  score += Math.max(0, 15 - wuxingDiff);

  // 日支不同加分
  if (bazi1.day.zhi !== bazi2.day.zhi) score += 5;

  // 大运同步加分
  const dy1Year = bazi1.daYun[0]?.startAge ?? 0;
  const dy2Year = bazi2.daYun[0]?.startAge ?? 0;
  if (Math.abs(dy1Year - dy2Year) < 5) score += 5;

  // 喜忌互克扣分
  const fav1 = new Set(bazi1.favorable);
  const fav2 = new Set(bazi2.favorable);
  const unfav1 = new Set(bazi1.unfavorable);
  const unfav2 = new Set(bazi2.unfavorable);
  bazi1.favorable.forEach(f => { if (unfav2.has(f)) score -= 3; });
  bazi2.favorable.forEach(f => { if (unfav1.has(f)) score -= 3; });

  score = Math.min(100, Math.max(0, Math.round(score)));
  const rating =
    score >= 85 ? '天作之合' :
    score >= 75 ? '非常合适' :
    score >= 65 ? '比较合适' :
    score >= 55 ? '需要磨合' : '不太合适';

  return { person1: bazi1, person2: bazi2, score, rating };
}

// ==================== 兼容旧接口（供现有组件使用） ====================
export function calcBazi(
  name: string,
  gender: 'male' | 'female',
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number
): SingleBaziResult {
  return calcSingleBazi({
    name, gender, year, month, day, hour, minute,
    calendar: 'gregorian',
  });
}
