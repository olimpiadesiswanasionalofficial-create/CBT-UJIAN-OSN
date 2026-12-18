export const OFFICIAL_FINAL_AWARDS = ['JUARA 1', 'JUARA 2', 'JUARA 3'] as const;
export type OfficialFinalAward = (typeof OFFICIAL_FINAL_AWARDS)[number];

export interface AwardCandidateStudent {
  predikatJuaraAdmin?: string | null;
  predikatJuara?: string | null;
}

export function normalizeOfficialFinalAward(raw: unknown): OfficialFinalAward | '' {
  const clean = String(raw || '').trim().toUpperCase();
  if (clean === 'JUARA 1' || clean === 'JUARA 2' || clean === 'JUARA 3') {
    return clean;
  }
  return '';
}

export function canUserEditCertificateAward(activeScreen: 'PORTAL' | 'EXAM' | 'ADMIN'): boolean {
  return activeScreen === 'ADMIN';
}

export const PENDING_AWARD_CERT_LOCK_MESSAGE =
  'Rekapitulasi nilai serta penentuan juara (menunggu pengesahan proses validasi dan kurasi panitia OSN).';

export const UNPAID_CERT_LOCK_MESSAGE =
  'Maaf, Anda belum dapat mengunduh E-Sertifikat. Silakan selesaikan pembayaran/pelunasan Ticket Final terlebih dahulu.';

export interface CertificateDownloadGuardStudent extends AwardCandidateStudent {
  statusTiketFinal?: string | null;
}

export interface CertificateDownloadGuardResult {
  allowed: boolean;
  reason: 'allowed' | 'unpaid' | 'pending_award';
  message: string;
}

export function resolveFinalCertificateAwardLabel(
  student: AwardCandidateStudent | null | undefined,
  activeScreen: 'PORTAL' | 'EXAM' | 'ADMIN',
  adminSelectedAward?: string
): OfficialFinalAward | '' {
  const fromStudent =
    normalizeOfficialFinalAward(student?.predikatJuaraAdmin) ||
    normalizeOfficialFinalAward(student?.predikatJuara);
  if (fromStudent) {
    return fromStudent;
  }
  if (activeScreen === 'ADMIN') {
    return normalizeOfficialFinalAward(adminSelectedAward);
  }
  return '';
}

export function getStudentCertificateDownloadGuard(
  student: CertificateDownloadGuardStudent | null | undefined,
  activeScreen: 'PORTAL' | 'EXAM' | 'ADMIN'
): CertificateDownloadGuardResult {
  if (activeScreen === 'ADMIN') {
    return { allowed: true, reason: 'allowed', message: '' };
  }
  const isPaid = String(student?.statusTiketFinal || '').trim().toUpperCase() === 'AKTIF_LUNAS';
  if (!isPaid) {
    return {
      allowed: false,
      reason: 'unpaid',
      message: UNPAID_CERT_LOCK_MESSAGE,
    };
  }
  const officialAward =
    normalizeOfficialFinalAward(student?.predikatJuaraAdmin) ||
    normalizeOfficialFinalAward(student?.predikatJuara);
  if (!officialAward) {
    return {
      allowed: false,
      reason: 'pending_award',
      message: PENDING_AWARD_CERT_LOCK_MESSAGE,
    };
  }
  return { allowed: true, reason: 'allowed', message: '' };
}
