// Au revoir - GARDEN THEMES: the map's BASE palette, chosen by the player (Settings -> 정원 테마).
// Colour values: copied from map-palette-experiment/palettes.js (that file is left untouched; ids renamed for the game,
// the pastel set is now 'basic' = 기본 정원, the first-run default).
//
// Palette pipeline (what the map is painted with):
//   effective = layers.reduce((C, layer) => layer.fn(C, ctx), THEME[id].C)
//   - THEME  the base palette (this file; persisted per player)
//   - layers future modifiers stacked on top, in order: e.g. 'season' (autumn crowns), 'weather' (overcast desaturate).
//            Each is a pure function (C, ctx) -> C that returns a full colour table; it never mutates its input.
//            They are NOT saved with the theme: the theme stays the player's choice, the layers come from game state.
//
// Every theme sets every key of C (the colour table of config.js). Keys and what they paint: see
// map-palette-experiment/palettes.js (header comment).

const BASIC = {
  ground: '#dde8c8', page: '#dde8c8', lawn: '#d5e4bf', lawn2: '#c4d9ad', lawn3: '#b4cc9c', lawn4: '#a8c391', meadow: '#e3e9cf',
  sage: '#a9c49a', sageDk: '#8fb283', sageLt: '#c3d8ae', mint: '#dbe8c6',
  pink: '#f7cfd6', rose: '#f2b8c4', roseDk: '#e59fb0', blush: '#fde3e6', peach: '#fbd5c0',
  lav: '#c8b8e8', lavDk: '#b3a0dc', lavLt: '#e2d8f4',
  ivory: '#fffaf1', butter: '#fbe2a0', wall: '#fbf3e4', wallDk: '#f0e4d0',
  roof: '#c4b3e6', roofDk: '#ad9bd6', wood: '#e2bf98', woodDk: '#cfa47c',
  stone: '#ece8e0', stoneDk: '#dcd6cc', path: '#f8f2e6', pathStone: '#ebe3d4',
  water: '#bfd9ee', waterDk: '#a9c9e6', waterRim: '#f6f6f0', pad: '#b9d4a4',
};

export const THEMES = [
  { id: 'basic', name: '기본 정원', desc: '파스텔 연두와 라일락', C: BASIC },
  { id: 'sunlit', name: '햇살 정원', desc: '버터 옐로 · 연두 · 크림', C: {
    ground: '#e4e6b0', page: '#e4e6b0', lawn: '#d9e6a4', lawn2: '#c6da86', lawn3: '#b4cd72', lawn4: '#a3c063', meadow: '#f1e8b0',
    path: '#fff8e0', pathStone: '#f0e0b4', water: '#c2e4e2', waterDk: '#a3d2d4', waterRim: '#fffbe6', pad: '#b4cf74',
    stone: '#f0eacf', stoneDk: '#ddd2ae', sage: '#a6c466', sageDk: '#86aa4c', sageLt: '#c5dc82', mint: '#e6eeb0',
    pink: '#ffe08a', rose: '#f9c75c', roseDk: '#eeae44', blush: '#fff1c0', peach: '#fcd59e', lav: '#f6b97c', lavDk: '#eca260', lavLt: '#fde0b8',
    ivory: '#fffbea', butter: '#ffcf5a', wall: '#fff6da', wallDk: '#f4e3b6', roof: '#f3cc80', roofDk: '#e6b764', wood: '#e2b77c', woodDk: '#c99a5e',
  } },
  { id: 'moss', name: '이끼 숲', desc: '세이지 · 올리브 · 흙빛', C: {
    ground: '#c9cca8', page: '#c9cca8', lawn: '#c0c89c', lawn2: '#a9b483', lawn3: '#97a473', lawn4: '#869565', meadow: '#d3ceaa',
    path: '#ecdfc2', pathStone: '#d2bf98', water: '#a8c4bb', waterDk: '#8aaea4', waterRim: '#e9e6d4', pad: '#8d9f66',
    stone: '#d8d4c2', stoneDk: '#bcb7a2', sage: '#8e9f68', sageDk: '#74864c', sageLt: '#a9b682', mint: '#c6cca2',
    pink: '#dcb59a', rose: '#c99b7c', roseDk: '#b28468', blush: '#ecdcc6', peach: '#dcbc8e', lav: '#b8a8b4', lavDk: '#a1909c', lavLt: '#d8cdd0',
    ivory: '#f5f0e0', butter: '#dcc070', wall: '#eee5d0', wallDk: '#dccdb0', roof: '#9a8762', roofDk: '#82704e', wood: '#b48e64', woodDk: '#97724e',
  } },
  { id: 'seaside', name: '바닷가 마을', desc: '아쿠아 · 청록 · 모래 · 산호', C: {
    ground: '#ecdcb4', page: '#ecdcb4', lawn: '#cde5d0', lawn2: '#b2d7c0', lawn3: '#9ccbb2', lawn4: '#88bea6', meadow: '#f1e5c6',
    path: '#fff8e8', pathStone: '#ead8b0', water: '#98d6d8', waterDk: '#70c2c8', waterRim: '#fffaf0', pad: '#9ccfae',
    stone: '#eee8dc', stoneDk: '#d6cdbc', sage: '#86c0a8', sageDk: '#62a690', sageLt: '#acd6c2', mint: '#d4ece0',
    pink: '#ffbfac', rose: '#ff9c88', roseDk: '#ee826e', blush: '#ffe0d4', peach: '#ffd0a2', lav: '#9fd4de', lavDk: '#7cc0ce', lavLt: '#d0ecf0',
    ivory: '#fffcf4', butter: '#ffd683', wall: '#fdfaf2', wallDk: '#e8e4d8', roof: '#86c0c8', roofDk: '#6eaab4', wood: '#d8c09a', woodDk: '#bba27e',
  } },
  { id: 'peach', name: '복숭아 노을', desc: '살구 · 테라코타 · 말린 장미', C: {
    ground: '#ead6bc', page: '#ead6bc', lawn: '#e2d6aa', lawn2: '#d2c898', lawn3: '#c4ba88', lawn4: '#b6ac7a', meadow: '#f4d8c6',
    path: '#fff1e2', pathStone: '#ecd0b6', water: '#c6cce4', waterDk: '#abb4d8', waterRim: '#fff2e8', pad: '#bfb888',
    stone: '#eedccc', stoneDk: '#dac2ac', sage: '#b8b086', sageDk: '#9c946c', sageLt: '#d0c89c', mint: '#eadcbe',
    pink: '#f6bea8', rose: '#e29e92', roseDk: '#cc867c', blush: '#fbdfd0', peach: '#f9c498', lav: '#d4a6b2', lavDk: '#be8e9c', lavLt: '#eed2d6',
    ivory: '#fff6ea', butter: '#f6bf78', wall: '#fcebdc', wallDk: '#f0d4be', roof: '#de9a7e', roofDk: '#ca8468', wood: '#d6a27a', woodDk: '#bb8660',
  } },
  { id: 'moon', name: '달빛 정원', desc: '라벤더 · 슬레이트 블루 · 은빛 녹색', C: {
    ground: '#cdd6d4', page: '#cdd6d4', lawn: '#c6d6cc', lawn2: '#b2c6bb', lawn3: '#a0b8ad', lawn4: '#90aaa0', meadow: '#d9d4e8',
    path: '#f4f3fa', pathStone: '#d9d8ea', water: '#a6bce0', waterDk: '#8aa2d2', waterRim: '#eff1f8', pad: '#a0b8ac',
    stone: '#e4e4ec', stoneDk: '#cacbd8', sage: '#94ada4', sageDk: '#7a948c', sageLt: '#b4c8c0', mint: '#d6e2de',
    pink: '#dacdf0', rose: '#bdaee2', roseDk: '#a496d2', blush: '#eee8f8', peach: '#c8d2ee', lav: '#a6a2d8', lavDk: '#8c88c6', lavLt: '#d8d6f0',
    ivory: '#f7f7fc', butter: '#f0e4b0', wall: '#eeeef5', wallDk: '#d9d9e8', roof: '#8494ba', roofDk: '#6e7ea8', wood: '#bcaeb0', woodDk: '#a29496',
  } },
];
export const DEFAULT_THEME = 'basic';
const KEYS = Object.keys(BASIC);
for (const t of THEMES) for (const k of KEYS) if (!t.C[k]) throw new Error(`theme ${t.id}: missing colour ${k}`);
export const themeById = (id) => THEMES.find((t) => t.id === id);

/**
 * createThemeStore({ storage, key, apply }): the player's garden theme.
 *   committed   the saved theme id (first run: DEFAULT_THEME); survives reloads (localStorage)
 *   previewing  the id shown right now (= committed unless a preview is open)
 *   preview(id) paint the map with id, nothing saved;  apply() save previewing;  cancel() back to committed
 *   setLayer(name, fn | null, ctx)  add / replace / remove a palette layer on top of the theme (season, weather, ...)
 *   apply(C) is the map's painter: called with the full effective colour table whenever it changes.
 */
export function createThemeStore({ storage = globalThis.localStorage, key = 'aurevoir.gardenTheme.v1', apply } = {}) {
  const load = () => { try { const v = storage?.getItem(key); return themeById(v) ? v : DEFAULT_THEME; } catch { return DEFAULT_THEME; } };
  const state = { committed: load(), previewing: null, layers: [] };
  state.previewing = state.committed;
  const effective = (id = state.previewing) => state.layers.reduce((C, L) => ({ ...C, ...L.fn(C, L.ctx) }), themeById(id).C);
  const paint = () => apply?.(effective(), state);
  return {
    state, effective, paint,
    get theme() { return themeById(state.previewing); },
    preview(id) { if (!themeById(id) || id === state.previewing) return; state.previewing = id; paint(); },
    apply() { state.committed = state.previewing; try { storage?.setItem(key, state.committed); } catch {} return state.committed; },
    cancel() { if (state.previewing === state.committed) return; state.previewing = state.committed; paint(); },
    // replacing a layer keeps its place in the stack (season stays under weather when the snow amount repaints it)
    setLayer(name, fn, ctx = {}) { const i = state.layers.findIndex((L) => L.name === name);
      if (!fn) { if (i >= 0) state.layers.splice(i, 1); } else if (i >= 0) state.layers[i] = { name, fn, ctx }; else state.layers.push({ name, fn, ctx }); paint(); },
  };
}
