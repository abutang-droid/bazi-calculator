/**
 * 城市坐标数据查询模块
 * 数据来源：city-data-standalone v1.0.0（432城，WGS84，含时区）
 * 覆盖：中国382城 + 全球50城
 */

export interface CityRecord {
  city: string;
  country: string;
  province: string;
  lng: number;
  lat: number;
  timezone: string;
  alias?: string[];
}

export interface CityCoords {
  city: string;
  province: string;
  country: string;
  lng: number;
  lat: number;
  timezone: string;
}

const CITY_DATA_URL = '/manus-storage/city-data-global_9021e7f5.json'; // v3: 新增106个县级市（石首、荆州、义乌等），总计592城市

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
 * 查询城市坐标
 * 优先级：
 *   1. 精确匹配 city
 *   2. alias 精确匹配
 *   3. city 包含查询词（如查询“石首”匹配“石首市”）
 *   4. 查询词包含 city，但要求 city 长度超过2（避免单字误匹配）且匹配的字符串展开后必须是完整城市名
 *   5. alias 模精匹配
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
  // 4. 查询词包含 city，但 city 必须长度 >= 2 且必须是完整词（避免 "吉林四平" 匹配 "吉林"）
  // 规则：匹配的 city 名必须在查询词中是独立的词组（前后不能是汉字）
  if (!found) {
    found = data.find(c => {
      if (!c.city || c.city.length < 2) return false;
      if (!cityName.includes(c.city)) return false;
      // 检查 city 在 cityName 中的位置，前后不能是汉字（避免子字符串误匹配）
      const idx = cityName.indexOf(c.city);
      const before = idx > 0 ? cityName[idx - 1] : '';
      const after = idx + c.city.length < cityName.length ? cityName[idx + c.city.length] : '';
      // 如果前后都是汉字，说明是更大城市名的一部分，不匹配
      const isChinese = (ch: string) => /[\u4e00-\u9fff]/.test(ch);
      if (isChinese(before) || isChinese(after)) return false;
      return true;
    });
  }
  // 5. alias 模精匹配
  if (!found) found = data.find(c => c.alias?.some(a => a.includes(cityName) || cityName.includes(a)));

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
 */
export function getCityCoordsSync(cityName: string): CityCoords | null {
  if (!_cityData || !cityName) return null;
  const found = _cityData.find(c =>
    c.city === cityName ||
    c.alias?.includes(cityName) ||
    c.city.includes(cityName)
  );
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
 * 搜索城市（模糊匹配，返回前 N 条）
 */
export function searchCities(query: string, limit = 10): CityRecord[] {
  if (!_cityData || !query) return [];
  const q = query.toLowerCase();
  return _cityData
    .filter(c =>
      c.city.includes(query) ||
      c.province?.includes(query) ||
      c.alias?.some(a => a.toLowerCase().includes(q))
    )
    .slice(0, limit);
}
