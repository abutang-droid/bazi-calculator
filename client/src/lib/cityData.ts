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

const CITY_DATA_URL = '/manus-storage/city-data-global_4ed7ccd3.json'; // v2: 添加全球主要城市（旧金山、纳约、温哥华等）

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
 * 优先级：精确匹配 city → alias 匹配 → 模糊匹配
 */
export async function getCityCoords(cityName: string): Promise<CityCoords | null> {
  if (!cityName) return null;
  const data = await loadCityData();

  // 1. 精确匹配
  let found = data.find(c => c.city === cityName);
  // 2. alias 匹配
  if (!found) found = data.find(c => c.alias?.includes(cityName));
  // 3. 模糊匹配
  if (!found) found = data.find(c =>
    c.city.includes(cityName) ||
    cityName.includes(c.city) ||
    c.alias?.some(a => a.includes(cityName))
  );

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
