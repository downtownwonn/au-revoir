// Au revoir - interaction: the dog's LIFE PROFILE - what the owner remembers of how this dog really was. One plain object
// (saved per dog); every field is optional and falls back to the breed's default (traits.js). The brain reads it for
// how OFTEN it does things (behaviour weights) and HOW it answers (reactions). Labels are for the owner's form.
import { BREED_TRAITS, DEFAULT_NAMES } from './traits.js';

export const TRAIT_FIELDS = [
  ['energy', '활동량', '느긋함', '에너지 넘침'],
  ['sociability', '사람 좋아함', '혼자가 편함', '늘 곁에'],
  ['curiosity', '호기심', '무던함', '뭐든 궁금'],
  ['confidence', '대담함', '겁이 많음', '당당함'],
];
// habits: [id, label] - each changes how often something happens (brain.js HABIT_EFFECT)
export const HABITS = [
  ['sniffer', '냄새 맡기 대장'], ['watcher', '움직이는 것 지켜보기'], ['zoomies', '갑자기 우다다'], ['checkIn', '자주 나를 돌아봄'],
  ['followsMe', '졸졸 따라다님'], ['tilter', '고개 갸웃 자주'], ['napper', '잠꾸러기'], ['stretcher', '일어나면 꼭 기지개'],
  ['circleLie', '빙글 돌고 눕기'], ['lookout', '멀리 바라보기'], ['marker', '영역 표시'], ['alert', '작은 소리·움직임에 예민'],
];
export const CHOICES = {
  spot: ['좋아하던 곳', [['', '없음'], ['flowers', '꽃밭'], ['water', '물가'], ['bench', '벤치 곁'], ['tree', '나무 그늘'], ['cottage', '집 앞']]],
  creature: ['좋아하던 친구', [['', '없음'], ['butterfly', '나비'], ['bird', '새'], ['bee', '벌'], ['dragonfly', '잠자리']]],
  play: ['좋아하던 놀이', [['zoomies', '뛰어다니기'], ['chase', '쫓아가기'], ['bow', '놀자 인사']]],
  water: ['물', [['like', '좋아함'], ['', '보통'], ['avoid', '싫어함']]],
  rain: ['비', [['dislike', '싫어함'], ['', '보통'], ['like', '좋아함']]],
  rhythm: ['하루 리듬', [['', '보통'], ['morning', '아침형'], ['evening', '저녁형'], ['sleepy', '종일 잠꾸러기']]],
  call: ['이름 부르면', [['always', '늘 달려옴'], ['', '대체로 옴'], ['selective', '기분 따라']]],
  affection: ['애정 표현', [['clingy', '찰싹 붙음'], ['', '다정함'], ['independent', '쿨함']]],
};

export function defaultProfile(breedId) {
  const b = BREED_TRAITS[breedId] || {};
  return { name: DEFAULT_NAMES[breedId] || '', traits: { energy: b.energy ?? 0, sociability: b.sociability ?? 0, curiosity: b.curiosity ?? 0, confidence: b.confidence ?? 0 },
    habits: [...(b.habits || [])], spot: '', creature: '', play: 'zoomies', water: '', rain: '', rhythm: '', call: '', affection: '', memo: '' };
}
/** a stored / partial profile -> a complete one */
export function normalizeProfile(p, breedId) {
  const d = defaultProfile(breedId); if (!p) return d;
  return { ...d, ...p, traits: { ...d.traits, ...(p.traits || {}) }, habits: Array.isArray(p.habits) ? p.habits : d.habits };
}
const KEY = (id) => 'au-revoir-profile-' + id;
export const loadProfile = (breedId) => { try { return normalizeProfile(JSON.parse(localStorage.getItem(KEY(breedId)) || 'null'), breedId); } catch { return defaultProfile(breedId); } };
export const saveProfile = (breedId, p) => localStorage.setItem(KEY(breedId), JSON.stringify(p));
export const hasProfile = (breedId) => !!localStorage.getItem(KEY(breedId));
