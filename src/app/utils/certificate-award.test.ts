import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  canUserEditCertificateAward,
  getStudentCertificateDownloadGuard,
  normalizeOfficialFinalAward,
  PENDING_AWARD_CERT_LOCK_MESSAGE,
  resolveFinalCertificateAwardLabel,
} from './certificate-award';

describe('certificate-award rules', () => {
  it('only allows ADMIN screen to change or assign certificate awards', () => {
    assert.equal(canUserEditCertificateAward('PORTAL'), false);
    assert.equal(canUserEditCertificateAward('EXAM'), false);
    assert.equal(canUserEditCertificateAward('ADMIN'), true);
  });

  it('normalizes only valid JUARA 1, JUARA 2, JUARA 3 values', () => {
    assert.equal(normalizeOfficialFinalAward('juara 1'), 'JUARA 1');
    assert.equal(normalizeOfficialFinalAward(' JUARA 2 '), 'JUARA 2');
    assert.equal(normalizeOfficialFinalAward('JUARA 3'), 'JUARA 3');
    assert.equal(normalizeOfficialFinalAward('FINALIS TERBAIK'), '');
    assert.equal(normalizeOfficialFinalAward('BELUM DITETAPKAN'), '');
    assert.equal(normalizeOfficialFinalAward(''), '');
  });

  it('returns blank string when Admin has not assigned an award yet', () => {
    assert.equal(resolveFinalCertificateAwardLabel({}, 'EXAM', 'JUARA 1'), '');
    assert.equal(resolveFinalCertificateAwardLabel({}, 'PORTAL', 'JUARA 2'), '');
    assert.equal(resolveFinalCertificateAwardLabel({ predikatJuara: '' }, 'ADMIN', ''), '');
  });

  it('returns official Admin award when assigned on student record', () => {
    assert.equal(
      resolveFinalCertificateAwardLabel({ predikatJuaraAdmin: 'JUARA 2' }, 'EXAM', ''),
      'JUARA 2'
    );
    assert.equal(
      resolveFinalCertificateAwardLabel({ predikatJuara: 'juara 3' }, 'PORTAL', ''),
      'JUARA 3'
    );
  });

  it('locks E-Certificate PDF download for closed participants without Admin winner designation', () => {
    const res = getStudentCertificateDownloadGuard(
      { statusTiketFinal: 'AKTIF_LUNAS', predikatJuaraAdmin: '' },
      'EXAM'
    );
    assert.equal(res.allowed, false);
    assert.equal(res.reason, 'pending_award');
    assert.equal(
      res.message,
      'Rekapitulasi nilai serta penentuan juara (menunggu pengesahan proses validasi dan kurasi panitia OSN).'
    );
    assert.equal(res.message, PENDING_AWARD_CERT_LOCK_MESSAGE);
  });

  it('unlocks E-Certificate PDF download once Admin assigns official winner award, and always allows ADMIN', () => {
    const unlocked = getStudentCertificateDownloadGuard(
      { statusTiketFinal: 'AKTIF_LUNAS', predikatJuaraAdmin: 'JUARA 1' },
      'EXAM'
    );
    assert.equal(unlocked.allowed, true);
    assert.equal(unlocked.reason, 'allowed');

    const adminBypass = getStudentCertificateDownloadGuard(
      { statusTiketFinal: 'TERKUNCI', predikatJuaraAdmin: '' },
      'ADMIN'
    );
    assert.equal(adminBypass.allowed, true);

    const unpaid = getStudentCertificateDownloadGuard(
      { statusTiketFinal: 'TERKUNCI', predikatJuaraAdmin: '' },
      'EXAM'
    );
    assert.equal(unpaid.allowed, false);
    assert.equal(unpaid.reason, 'unpaid');
  });
});
