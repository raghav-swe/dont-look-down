import { AssetType, defineAssets } from '@iwsdk/core';

const url = (p: string): string =>
  `${import.meta.env.BASE_URL}${p.replace(/^\/+/u, '')}`;

const tex = (p: string, name: string) => ({
  url: url(p),
  type: AssetType.Texture,
  name,
});

// Camera index 1..6 -> empty-room feed (CONTEXT.md section 3.3 layout).
export const CCTV_EMPTY_IDS = [
  'cctv-1-empty',
  'cctv-2-empty',
  'cctv-3-empty',
  'cctv-4-empty',
  'cctv-5-empty',
  'cctv-6-empty',
] as const;

export default defineAssets({
  'security-panorama': tex(
    'assets/panorama/security_room_360.jpg',
    'Security Room panorama',
  ),
  'cctv-1-empty': tex('assets/cctv/cam01_patient_ward_empty.webp', 'Patient Ward'),
  'cctv-2-empty': tex('assets/cctv/cam02_janitor_empty.webp', 'Janitor'),
  'cctv-3-empty': tex('assets/cctv/cam03_reception_empty.webp', 'Reception'),
  'cctv-4-empty': tex('assets/cctv/cam04_parking_empty.webp', 'Parking'),
  'cctv-5-empty': tex('assets/cctv/cam05_visitor_lounge_empty.webp', 'Visitor Lounge'),
  'cctv-6-empty': tex('assets/cctv/cam06_canteen_empty.webp', 'Canteen'),
});
