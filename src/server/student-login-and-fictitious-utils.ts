export function normalizeIndonesianPhone(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62') && digits.length >= 9) {
    return '0' + digits.slice(2);
  }
  if (digits.startsWith('8')) {
    return '0' + digits;
  }
  return digits;
}

export function findStudentByNameAndPhone<T extends { namaAnak: string; noWa: string }>(
  students: readonly T[],
  nama: string,
  noWa: string
): T | undefined {
  const namaClean = String(nama || '').trim().toLowerCase();
  const phoneClean = normalizeIndonesianPhone(noWa);
  if (!namaClean || !phoneClean) return undefined;

  return students.find(
    (s) =>
      String(s.namaAnak || '').trim().toLowerCase() === namaClean &&
      normalizeIndonesianPhone(s.noWa) === phoneClean
  );
}

/**
 * Generates an interleaved boolean array of length `targetCount` where
 * `true` represents a failing ("gagal lolos") record and exact `Math.round(targetCount * 0.3)`
 * items (30%) are marked `true`.
 */
export function buildFictitiousOutcomePlan(targetCount: number): boolean[] {
  const count = Math.max(0, Math.floor(targetCount));
  const plan = new Array<boolean>(count).fill(false);
  if (count === 0) return plan;

  const failCount = Math.round(count * 0.3);
  let placed = 0;
  for (let i = 0; i < count; i++) {
    const expectedPlaced = Math.floor(((i + 1) * failCount) / count);
    if (expectedPlaced > placed) {
      plan[i] = true;
      placed++;
    }
  }
  return plan;
}
