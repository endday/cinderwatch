// 世界半宽 128（256x256），分成 16x16 个区块，按需加载。
export const BH = 128;
export const CHUNK = 16;
export const NCH = 16;
export const CELL = 0.8;
export const ROAD_HALF = 1.6;
export const PATH_STEP = 1.2;
export const CHUNK_LOAD_R = 2;
export const CHUNK_UNLOAD_R = 3;

export const POI_META = {
  keep:       { key: 'keep',       name: '北境堡垒',   r: 11.0, flatR: 9.5,  clearR: 12.8 },
  arena:      { key: 'arena',      name: '仪式竞技场', r: 11.5, flatR: 10.0, clearR: 13.0 },
  cathedral:  { key: 'cathedral',  name: '破败教堂',   r: 9.2,  flatR: 8.2,  clearR: 11.2 },
  courtyard:  { key: 'courtyard',  name: '废弃哨所',   r: 8.8,  flatR: 7.8,  clearR: 10.6 },
  graveyard:  { key: 'graveyard',  name: '古代陵墓',   r: 8.0,  flatR: 6.8,  clearR: 9.5 },
  crossroads: { key: 'crossroads', name: '荒野驿站',   r: 7.0,  flatR: 5.8,  clearR: 8.4 },
  ruinTower:  { key: 'ruinTower',  name: '残破高塔',   r: 7.2,  flatR: 6.0,  clearR: 8.8 },
  sanctum:    { key: 'sanctum',    name: '远古圣坛',   r: 7.2,  flatR: 6.0,  clearR: 8.8 },
  cave:       { key: 'cave',       name: '幽暗洞窟',   r: 7.0,  flatR: 5.6,  clearR: 8.6 },
  // 基地里的功能建筑
  campDepot:  { key: 'campDepot',  name: '仓库',       r: 6.0,  flatR: 5.0,  clearR: 7.5 },
  campForge:  { key: 'campForge',  name: '灰烬铁砧',   r: 5.5,  flatR: 4.5,  clearR: 7.0 },
  campBoard:  { key: 'campBoard',  name: '悬赏板',     r: 5.0,  flatR: 4.0,  clearR: 6.5 },
  campAltar:  { key: 'campAltar',  name: '升级台',     r: 6.0,  flatR: 5.0,  clearR: 7.5 },
};
