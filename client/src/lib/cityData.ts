/**
 * 城市坐标数据查询模块
 * 数据来源：city-data-global v4（592城，含拼音首字母，WGS84，含时区）
 * 覆盖：中国542城（含县级市）+ 全球50城
 */

export interface CityRecord {
  city: string;
  country: string;
  province: string;
  lng: number;
  lat: number;
  timezone: string;
  alias?: string[];
  pinyin?: string; // 拼音首字母，如 "北京" → "BJ"
}

export interface CityCoords {
  city: string;
  province: string;
  country: string;
  lng: number;
  lat: number;
  timezone: string;
}

// v4: 新增拼音首字母字段，592城市（含106个县级市）
const CITY_DATA_URL = '/manus-storage/city-data-global-v2_9233fab2.json';

// 内存缓存
let _cityData: CityRecord[] | null = null;
let _loadPromise: Promise<CityRecord[]> | null = null;

async function loadCityData(): Promise<CityRecord[]> {
  if (_cityData) return _cityData;
  if (_loadPromise) return _loadPromise;

  _loadPromise = fetch(CITY_DATA_URL)
    .then(r => r.json() as Promise<CityRecord[]>)
    .then(data => {
      _cityData = data;
      return data;
    })
    .catch(err => {
      console.error('cityData: 加载失败', err);
      _loadPromise = null;
      return [] as CityRecord[];
    });

  return _loadPromise;
}

/**
 * 检查字符是否为汉字
 */
function isChinese(ch: string): boolean {
  return /[\u4e00-\u9fff]/.test(ch);
}

/**
 * 查询城市坐标
 * 匹配优先级：
 *   1. 精确匹配 city
 *   2. alias 精确匹配
 *   3. city 包含查询词（如查询"石首"匹配"石首市"）
 *   4. 查询词包含 city（汉字边界保护，避免"吉林四平"误匹配"吉林"）
 *   5. alias 模糊匹配
 */
export async function getCityCoords(cityName: string): Promise<CityCoords | null> {
  if (!cityName) return null;
  const data = await loadCityData();

  // 1. 精确匹配 city
  let found = data.find(c => c.city === cityName);
  // 2. alias 精确匹配
  if (!found) found = data.find(c => c.alias?.includes(cityName));
  // 3. city 包含查询词（如 "石首" 匹配 "石首市"）
  if (!found) found = data.find(c => c.city.includes(cityName));
  // 4. 查询词包含 city，但 city 必须长度 >= 2 且必须是完整词（汉字边界保护）
  if (!found) {
    found = data.find(c => {
      if (!c.city || c.city.length < 2) return false;
      if (!cityName.includes(c.city)) return false;
      const idx = cityName.indexOf(c.city);
      const before = idx > 0 ? cityName[idx - 1] : '';
      const after = idx + c.city.length < cityName.length ? cityName[idx + c.city.length] : '';
      if (isChinese(before) || isChinese(after)) return false;
      return true;
    });
  }
  // 5. alias 模糊匹配
  if (!found) found = data.find(c => c.alias?.some(a => a.includes(cityName) || cityName.includes(a)));
  // 6. 拼音首字母匹配（如 "BJ" 匹配北京，仅当输入为纯字母时生效）
  if (!found && /^[A-Za-z]+$/.test(cityName)) {
    const upper = cityName.toUpperCase();
    found = data.find(c => c.pinyin === upper);
    if (!found) found = data.find(c => c.pinyin?.startsWith(upper));
  }

  if (!found) return null;
  return {
    city: found.city,
    province: found.province,
    country: found.country,
    lng: found.lng,
    lat: found.lat,
    timezone: found.timezone || '+8',
  };
}

/**
 * 同步查询（仅在数据已加载时有效）
 * 与异步版本保持相同的汉字边界保护逻辑
 */
export function getCityCoordsSync(cityName: string): CityCoords | null {
  if (!_cityData || !cityName) return null;

  // 1. 精确匹配
  let found = _cityData.find(c => c.city === cityName);
  // 2. alias 精确匹配
  if (!found) found = _cityData.find(c => c.alias?.includes(cityName));
  // 3. city 包含查询词
  if (!found) found = _cityData.find(c => c.city.includes(cityName));
  // 4. 查询词包含 city（汉字边界保护）
  if (!found) {
    found = _cityData.find(c => {
      if (!c.city || c.city.length < 2) return false;
      if (!cityName.includes(c.city)) return false;
      const idx = cityName.indexOf(c.city);
      const before = idx > 0 ? cityName[idx - 1] : '';
      const after = idx + c.city.length < cityName.length ? cityName[idx + c.city.length] : '';
      if (isChinese(before) || isChinese(after)) return false;
      return true;
    });
  }
  // 5. alias 模糊匹配
  if (!found) found = _cityData.find(c => c.alias?.some(a => a.includes(cityName) || cityName.includes(a)));
  // 6. 拼音首字母匹配
  if (!found && /^[A-Za-z]+$/.test(cityName)) {
    const upper = cityName.toUpperCase();
    found = _cityData.find(c => c.pinyin === upper);
    if (!found) found = _cityData.find(c => c.pinyin?.startsWith(upper));
  }

  if (!found) return null;
  return { city: found.city, province: found.province, country: found.country, lng: found.lng, lat: found.lat, timezone: found.timezone || '+8' };
}

/**
 * 预加载城市数据（在应用启动时调用）
 */
export function preloadCityData(): void {
  loadCityData();
}

/**
 * 获取所有已加载的城市列表（用于搜索建议）
 */
export function getAllCities(): CityRecord[] {
  return _cityData ?? [];
}

/**
 * 搜索城市（支持汉字名称、拼音首字母、alias，返回前 N 条，按匹配质量排序）
 *
 * 匹配优先级（分数越高越靠前）：
 *   10 - 城市名精确匹配
 *    8 - 拼音精确匹配（如 "BJ" → 北京）
 *    6 - 城市名前缀匹配
 *    5 - 拼音前缀匹配（如 "SH" → 上海、石家庄...）
 *    4 - 城市名包含匹配
 *    3 - alias 匹配
 *    2 - 省份名匹配
 */
export function searchCities(query: string, limit = 8): CityRecord[] {
  if (!_cityData || !query) return [];

  const q = query.trim();
  if (!q) return [];

  const qUpper = q.toUpperCase();
  const isAllAlpha = /^[A-Za-z]+$/.test(q); // 是否为纯字母（拼音首字母模式）

  type Scored = { record: CityRecord; score: number };
  const scored: Scored[] = [];

  for (const c of _cityData) {
    let score = 0;
    const py = (c.pinyin || '').toUpperCase();

    if (isAllAlpha) {
      // 拼音首字母搜索模式
      if (py === qUpper) {
        score = 10; // 拼音完全匹配（如 BJ → 北京）
      } else if (py.startsWith(qUpper)) {
        score = 8; // 拼音前缀匹配（如 SH → 上海、石家庄...）
      } else if (c.alias?.some(a => a.toLowerCase().startsWith(q.toLowerCase()))) {
        score = 6; // 英文别名前缀（如 Bei → Beijing）
      } else if (c.alias?.some(a => a.toLowerCase().includes(q.toLowerCase()))) {
        score = 3; // 英文别名包含
      }
    } else {
      // 汉字搜索模式
      if (c.city === q) {
        score = 10; // 精确匹配
      } else if (c.alias?.includes(q)) {
        score = 9; // alias 精确匹配
      } else if (c.city.startsWith(q)) {
        score = 7; // 前缀匹配
      } else if (c.city.includes(q)) {
        score = 5; // 包含匹配
      } else if (c.alias?.some(a => a.includes(q))) {
        score = 4; // alias 包含
      } else if (c.province?.includes(q)) {
        score = 2; // 省份匹配
      }
    }

    if (score > 0) {
      scored.push({ record: c, score });
    }
  }

  // 按分数降序，同分按城市名长度升序（精确优先）
  scored.sort((a, b) => b.score - a.score || a.record.city.length - b.record.city.length);

  return scored.slice(0, limit).map(s => s.record);
}
