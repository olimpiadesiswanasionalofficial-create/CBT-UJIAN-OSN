export interface ClosingBonusItem {
  id: string;
  title: string;
  badge: string;
  description: string;
  url: string;
}

const CLOSING_BONUS_ITEMS: readonly ClosingBonusItem[] = [
  {
    id: 'osn-playbook-1m',
    title: 'BONUS OSN Playbook 1 Million Special Free',
    badge: 'EKSKLUSIF CLOSING #1',
    description:
      'Panduan lengkap persiapan & strategi juara Olimpiade Siswa Nasional (OSN Playbook 1 Million Special Free) khusus peserta yang sudah Closing.',
    url: 'https://drive.google.com/drive/folders/1NOcl4hoPVUnQ6lwu4sYp5tnOhovY6JD6?usp=sharing',
  },
  {
    id: 'bank-soal-strategi-juara',
    title: 'BONUS Bank Soal Strategi Juara Olimpiade',
    badge: 'EKSKLUSIF CLOSING #2',
    description:
      'Koleksi lengkap Bank Soal & Strategi Juara Olimpiade khusus untuk mendampingi persiapan Babak Final.',
    url: 'https://drive.google.com/drive/folders/1XxF-kAjuYoOavKgIYO4zQ8-KmPyS2SLr?usp=sharing',
  },
];

export function isClosingStatusUnlocked(statusTiketFinal: string | undefined | null): boolean {
  return String(statusTiketFinal || '').trim().toUpperCase() === 'AKTIF_LUNAS';
}

export function getClosingBonusesForStatus(statusTiketFinal: string | undefined | null): ClosingBonusItem[] {
  if (!isClosingStatusUnlocked(statusTiketFinal)) {
    return [];
  }
  return CLOSING_BONUS_ITEMS.map((item) => ({ ...item }));
}

export function getAllClosingBonusesForAdmin(): ClosingBonusItem[] {
  return CLOSING_BONUS_ITEMS.map((item) => ({ ...item }));
}
