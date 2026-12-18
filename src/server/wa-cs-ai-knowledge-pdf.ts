import fs from 'node:fs';
import { join } from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import {
  type KnowledgeBlock,
  type KnowledgeDocConfigInput,
  type KnowledgePdfDocument,
  buildCekLolosJuaraKnowledgeDoc,
  buildExclusivePuspresnasKnowledgeDoc,
  buildPendaftaranFinalKnowledgeDoc,
  buildSekolahSertifikatPrivasiKnowledgeDoc,
  buildTeknisCbtAntiCheatKnowledgeDoc,
} from './wa-cs-ai-knowledge-content';

export type KnowledgeBaseDocId =
  | 'pendaftaran-final'
  | 'pembayaran-exclusive-puspresnas'
  | 'panduan-cek-lolos-juara'
  | 'panduan-pendaftaran-login-cbt-anticheat'
  | 'kemitraan-sekolah-esertifikat-bonus-privasi';

const PAGE_W = 595.28; // A4 portrait width (pt)
const PAGE_H = 841.89; // A4 portrait height (pt)
const MARGIN_X = 46;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 503.28 pt
const TOP_START_Y = PAGE_H - 64;
const BOTTOM_LIMIT_Y = 56;

const COLORS = {
  navy: rgb(0.06, 0.11, 0.22),
  navyLight: rgb(0.11, 0.2, 0.38),
  gold: rgb(0.85, 0.62, 0.08),
  goldSoft: rgb(0.996, 0.965, 0.875),
  slate900: rgb(0.06, 0.09, 0.16),
  slate700: rgb(0.2, 0.25, 0.33),
  slate500: rgb(0.39, 0.45, 0.54),
  slate300: rgb(0.8, 0.84, 0.88),
  slate200: rgb(0.89, 0.91, 0.94),
  slate100: rgb(0.95, 0.96, 0.98),
  slate50: rgb(0.976, 0.982, 0.99),
  white: rgb(1, 1, 1),
  emeraldDark: rgb(0.02, 0.37, 0.27),
  emeraldSoft: rgb(0.925, 0.988, 0.961),
  emeraldBorder: rgb(0.43, 0.85, 0.68),
  blueDark: rgb(0.08, 0.25, 0.56),
  blueSoft: rgb(0.937, 0.965, 1),
  blueBorder: rgb(0.58, 0.74, 0.96),
  amberDark: rgb(0.57, 0.25, 0.05),
  amberSoft: rgb(1, 0.98, 0.91),
  amberBorder: rgb(0.95, 0.76, 0.32),
  roseDark: rgb(0.62, 0.09, 0.2),
  roseSoft: rgb(1, 0.945, 0.95),
  roseBorder: rgb(0.95, 0.62, 0.68),
  tealDark: rgb(0.06, 0.36, 0.38),
  tealSoft: rgb(0.935, 0.985, 0.985),
  tealBorder: rgb(0.48, 0.82, 0.82),
};

function sanitizePdfText(raw: string): string {
  return String(raw ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/•/g, '-')
    .replace(/\u00a0/g, ' ')
    .replace(/[^\n\x20-\x7E\xA1-\xFF]/g, ' ');
}

function wrapTextLines(
  font: PDFFont,
  text: string,
  fontSize: number,
  maxWidth: number
): string[] {
  const clean = sanitizePdfText(text);
  const paragraphs = clean.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmedRight = para.replace(/\s+$/g, '');
    if (!trimmedRight.trim()) {
      lines.push('');
      continue;
    }

    const leadingSpacesMatch = trimmedRight.match(/^(\s+)/);
    const indent = leadingSpacesMatch ? leadingSpacesMatch[1] : '';
    const words = trimmedRight.trim().split(/\s+/);
    let currentLine = indent;

    for (const word of words) {
      const candidate = currentLine.trim()
        ? `${currentLine} ${word}`
        : `${indent}${word}`;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine.trim()) {
          lines.push(currentLine);
          currentLine = indent;
        }
        // Handle ultra-long tokens (like URLs) that exceed maxWidth on their own
        if (font.widthOfTextAtSize(`${indent}${word}`, fontSize) > maxWidth) {
          let chunk = indent;
          for (const ch of word) {
            if (font.widthOfTextAtSize(chunk + ch, fontSize) <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk.trim()) lines.push(chunk);
              chunk = indent + ch;
            }
          }
          currentLine = chunk;
        } else {
          currentLine = `${indent}${word}`;
        }
      }
    }

    if (currentLine.trim()) {
      lines.push(currentLine);
    }
  }

  return lines.length > 0 ? lines : [''];
}

function resolveFontPath(filename: string): string | null {
  const candidates = [
    join(process.cwd(), 'public', 'assets', 'fonts', filename),
    join(process.cwd(), 'dist', 'app', 'browser', 'assets', 'fonts', filename),
    join(import.meta.dirname, '../browser/assets/fonts', filename),
    join(import.meta.dirname, '../../public/assets/fonts', filename),
    join('/usr/share/fonts/truetype/liberation', filename),
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

class EditorialPdfBuilder {
  private pdfDoc!: PDFDocument;
  private fontReg!: PDFFont;
  private fontBold!: PDFFont;
  private pages: PDFPage[] = [];
  private currentPage!: PDFPage;
  private y = TOP_START_Y;
  private docSpec: KnowledgePdfDocument;

  constructor(docSpec: KnowledgePdfDocument) {
    this.docSpec = docSpec;
  }

  async build(): Promise<Uint8Array> {
    this.pdfDoc = await PDFDocument.create();
    this.pdfDoc.registerFontkit(fontkit);
    this.pdfDoc.setTitle(sanitizePdfText(this.docSpec.title));
    this.pdfDoc.setAuthor(sanitizePdfText(this.docSpec.institution));
    this.pdfDoc.setSubject(sanitizePdfText(this.docSpec.subtitle));
    this.pdfDoc.setKeywords([
      'ATMA',
      'OSN 2026',
      'WA CS AI',
      'Knowledge Base',
      'LKP Prestasi Nusantara',
      this.docSpec.id,
    ]);
    this.pdfDoc.setCreator('ATMA OSN 2026 Official Knowledge Base Engine');

    const regPath = resolveFontPath('LiberationSans-Regular.ttf');
    const boldPath = resolveFontPath('LiberationSans-Bold.ttf');

    this.fontReg = regPath
      ? await this.pdfDoc.embedFont(fs.readFileSync(regPath), { subset: true })
      : await this.pdfDoc.embedFont(StandardFonts.Helvetica);
    this.fontBold = boldPath
      ? await this.pdfDoc.embedFont(fs.readFileSync(boldPath), { subset: true })
      : await this.pdfDoc.embedFont(StandardFonts.HelveticaBold);

    this.renderCoverPage();

    for (const chapter of this.docSpec.chapters) {
      this.newPage();
      this.renderChapterBanner(chapter.number, chapter.title, chapter.summary);
      for (const block of chapter.blocks) {
        this.renderBlock(block);
      }
    }

    this.stampRunningHeadersAndFooters();
    return this.pdfDoc.save();
  }

  private newPage(): PDFPage {
    const page = this.pdfDoc.addPage([PAGE_W, PAGE_H]);
    this.pages.push(page);
    this.currentPage = page;
    this.y = TOP_START_Y;
    return page;
  }

  private ensureSpace(neededHeight: number): void {
    if (this.y - neededHeight < BOTTOM_LIMIT_Y) {
      this.newPage();
    }
  }

  private renderCoverPage(): void {
    const page = this.newPage();

    // Top dark navy hero header band
    const heroHeight = 222;
    const heroBottomY = PAGE_H - heroHeight;
    page.drawRectangle({
      x: 0,
      y: heroBottomY,
      width: PAGE_W,
      height: heroHeight,
      color: COLORS.navy,
    });
    // Accent gold rule at bottom of hero
    page.drawRectangle({
      x: 0,
      y: heroBottomY,
      width: PAGE_W,
      height: 5,
      color: COLORS.gold,
    });

    // Kicker badge bar
    const kickerText = sanitizePdfText(this.docSpec.badgeText);
    const kickerW = Math.min(CONTENT_W, this.fontBold.widthOfTextAtSize(kickerText, 8.2) + 18);
    page.drawRectangle({
      x: MARGIN_X,
      y: PAGE_H - 50,
      width: kickerW,
      height: 17,
      color: COLORS.gold,
    });
    page.drawText(kickerText, {
      x: MARGIN_X + 9,
      y: PAGE_H - 44.5,
      size: 8.2,
      font: this.fontBold,
      color: COLORS.navy,
    });

    // Institution & code
    page.drawText(sanitizePdfText(this.docSpec.institution), {
      x: MARGIN_X,
      y: PAGE_H - 69,
      size: 8.8,
      font: this.fontBold,
      color: rgb(0.75, 0.84, 0.98),
    });

    // Main title
    const titleLines = wrapTextLines(this.fontBold, this.docSpec.title, 17, CONTENT_W);
    let ty = PAGE_H - 95;
    for (const line of titleLines) {
      page.drawText(line, {
        x: MARGIN_X,
        y: ty,
        size: 17,
        font: this.fontBold,
        color: COLORS.white,
      });
      ty -= 21;
    }

    // Subtitle
    const subLines = wrapTextLines(this.fontReg, this.docSpec.subtitle, 9.4, CONTENT_W);
    ty -= 2;
    for (const line of subLines) {
      page.drawText(line, {
        x: MARGIN_X,
        y: ty,
        size: 9.4,
        font: this.fontReg,
        color: rgb(0.86, 0.9, 0.96),
      });
      ty -= 13;
    }

    // Legal line near bottom of hero
    const legalLines = wrapTextLines(this.fontReg, this.docSpec.legalLine, 7.6, CONTENT_W);
    let ly = heroBottomY + 12 + (legalLines.length - 1) * 9.5;
    for (const line of legalLines) {
      page.drawText(line, {
        x: MARGIN_X,
        y: ly,
        size: 7.6,
        font: this.fontReg,
        color: rgb(0.95, 0.83, 0.48),
      });
      ly -= 9.5;
    }

    // Metadata strip right below hero (auto-wrapped to prevent right-edge overflow)
    let curY = heroBottomY - 18;
    const metaText = sanitizePdfText(
      `Kode: ${this.docSpec.docCode}  |  ${this.docSpec.version}  |  Diperbarui: ${this.docSpec.issuedDate}`
    );
    const metaLines = wrapTextLines(this.fontBold, metaText, 8.1, CONTENT_W);
    for (const mLine of metaLines) {
      page.drawText(mLine, {
        x: MARGIN_X,
        y: curY,
        size: 8.1,
        font: this.fontBold,
        color: COLORS.slate700,
      });
      curY -= 11;
    }
    const audLines = wrapTextLines(
      this.fontReg,
      `Target Pengguna: ${this.docSpec.audience}`,
      8.0,
      CONTENT_W
    );
    for (const aLine of audLines) {
      page.drawText(aLine, {
        x: MARGIN_X,
        y: curY,
        size: 8.0,
        font: this.fontReg,
        color: COLORS.slate500,
      });
      curY -= 10.5;
    }

    // Divider
    curY -= 2;
    page.drawLine({
      start: { x: MARGIN_X, y: curY },
      end: { x: MARGIN_X + CONTENT_W, y: curY },
      thickness: 0.75,
      color: COLORS.slate200,
    });

    // Executive Key Facts (2-column grid)
    curY -= 15;
    page.drawText('RINGKASAN FAKTA KUNCI OPERASIONAL (ACUAN CEPAT WA CS AI)', {
      x: MARGIN_X,
      y: curY,
      size: 9.2,
      font: this.fontBold,
      color: COLORS.navy,
    });
    curY -= 8;

    const colGap = 10;
    const cardW = (CONTENT_W - colGap) / 2;
    for (let i = 0; i < this.docSpec.keyFacts.length; i += 2) {
      const leftFact = this.docSpec.keyFacts[i];
      const rightFact = this.docSpec.keyFacts[i + 1];

      const leftValLines = wrapTextLines(this.fontBold, leftFact.value, 8.3, cardW - 14);
      const rightValLines = rightFact
        ? wrapTextLines(this.fontBold, rightFact.value, 8.3, cardW - 14)
        : [];
      const maxValLines = Math.max(leftValLines.length, rightValLines.length, 1);
      const boxH = 19 + maxValLines * 10.5;

      const boxY = curY - boxH;

      // Left card
      page.drawRectangle({
        x: MARGIN_X,
        y: boxY,
        width: cardW,
        height: boxH,
        color: COLORS.slate50,
        borderColor: COLORS.slate200,
        borderWidth: 0.75,
      });
      page.drawText(sanitizePdfText(leftFact.label.toUpperCase()), {
        x: MARGIN_X + 7,
        y: curY - 10.5,
        size: 6.9,
        font: this.fontBold,
        color: COLORS.slate500,
      });
      let lvy = curY - 21.5;
      for (const line of leftValLines) {
        page.drawText(line, {
          x: MARGIN_X + 7,
          y: lvy,
          size: 8.3,
          font: this.fontBold,
          color: COLORS.navy,
        });
        lvy -= 10.5;
      }

      // Right card
      if (rightFact) {
        const rx = MARGIN_X + cardW + colGap;
        page.drawRectangle({
          x: rx,
          y: boxY,
          width: cardW,
          height: boxH,
          color: COLORS.slate50,
          borderColor: COLORS.slate200,
          borderWidth: 0.75,
        });
        page.drawText(sanitizePdfText(rightFact.label.toUpperCase()), {
          x: rx + 7,
          y: curY - 10.5,
          size: 6.9,
          font: this.fontBold,
          color: COLORS.slate500,
        });
        let rvy = curY - 21.5;
        for (const line of rightValLines) {
          page.drawText(line, {
            x: rx + 7,
            y: rvy,
            size: 8.3,
            font: this.fontBold,
            color: COLORS.navy,
          });
          rvy -= 10.5;
        }
      }

      curY = boxY - 6;
    }

    // Table of Contents on Cover Page (dynamically sized so 6 to 8 chapters fit cleanly)
    const isCompactToc = this.docSpec.chapters.length > 6;
    curY -= isCompactToc ? 7 : 10;
    page.drawText(
      `STRUKTUR ISI DOKUMEN KNOWLEDGE BASE (${this.docSpec.chapters.length} BAB LENGKAP)`,
      {
        x: MARGIN_X,
        y: curY,
        size: 9.2,
        font: this.fontBold,
        color: COLORS.navy,
      }
    );
    curY -= isCompactToc ? 7 : 9;

    const tocTitleSize = isCompactToc ? 7.6 : 8.1;
    const tocTitleStep = isCompactToc ? 9.2 : 10.2;
    const tocSumSize = isCompactToc ? 6.9 : 7.3;
    const tocSumStep = isCompactToc ? 8.3 : 9.2;
    const tocSumMaxLines = isCompactToc ? 1 : 2;
    const tocPad = isCompactToc ? 5 : 8;
    const tocGap = isCompactToc ? 3 : 4;

    for (const ch of this.docSpec.chapters) {
      const chTitleLines = wrapTextLines(
        this.fontBold,
        `${ch.number} - ${ch.title}`,
        tocTitleSize,
        CONTENT_W - 14
      );
      const chSumLines = wrapTextLines(
        this.fontReg,
        ch.summary,
        tocSumSize,
        CONTENT_W - 14
      ).slice(0, tocSumMaxLines);
      const blockH =
        chTitleLines.length * tocTitleStep + chSumLines.length * tocSumStep + tocPad;

      if (curY - blockH < 90) break;

      page.drawRectangle({
        x: MARGIN_X,
        y: curY - blockH,
        width: CONTENT_W,
        height: blockH,
        color: COLORS.white,
        borderColor: COLORS.slate200,
        borderWidth: 0.6,
      });

      let yText = curY - (isCompactToc ? 8.8 : 10.5);
      for (const line of chTitleLines) {
        page.drawText(line, {
          x: MARGIN_X + 7,
          y: yText,
          size: tocTitleSize,
          font: this.fontBold,
          color: COLORS.blueDark,
        });
        yText -= tocTitleStep;
      }
      for (const line of chSumLines) {
        page.drawText(line, {
          x: MARGIN_X + 7,
          y: yText,
          size: tocSumSize,
          font: this.fontReg,
          color: COLORS.slate700,
        });
        yText -= tocSumStep;
      }

      curY = curY - blockH - tocGap;
    }

    // Bottom RAG / AI Ingestion Readiness Banner
    const noteH = 40;
    const noteY = 46;
    page.drawRectangle({
      x: MARGIN_X,
      y: noteY,
      width: CONTENT_W,
      height: noteH,
      color: COLORS.emeraldSoft,
      borderColor: COLORS.emeraldBorder,
      borderWidth: 0.8,
    });
    page.drawText('SIAP UNGGAH KE PLATFORM WA CS AI (100% VECTOR TEXT / RAG-READY)', {
      x: MARGIN_X + 10,
      y: noteY + 26,
      size: 8.0,
      font: this.fontBold,
      color: COLORS.emeraldDark,
    });
    const ragNoteLines = wrapTextLines(
      this.fontReg,
      'Dokumen ini dirender dalam format teks vektor murni dengan struktur BAB, Tabel, FAQ (kode unik), Objection Handling, dan Template Balasan WhatsApp sehingga dapat langsung diindeks akurat oleh bot/AI WhatsApp.',
      7.4,
      CONTENT_W - 20
    );
    let rny = noteY + 15.5;
    for (const line of ragNoteLines.slice(0, 2)) {
      page.drawText(line, {
        x: MARGIN_X + 10,
        y: rny,
        size: 7.4,
        font: this.fontReg,
        color: COLORS.slate700,
      });
      rny -= 9;
    }
  }

  private renderChapterBanner(number: string, title: string, summary: string): void {
    const titleLines = wrapTextLines(this.fontBold, `${number}: ${title}`, 12.5, CONTENT_W - 24);
    const sumLines = wrapTextLines(this.fontReg, summary, 8.8, CONTENT_W - 24);
    const boxH = 18 + titleLines.length * 16 + sumLines.length * 12 + 10;

    this.ensureSpace(boxH + 14);

    const boxBottomY = this.y - boxH;
    this.currentPage.drawRectangle({
      x: MARGIN_X,
      y: boxBottomY,
      width: CONTENT_W,
      height: boxH,
      color: COLORS.navy,
    });
    this.currentPage.drawRectangle({
      x: MARGIN_X,
      y: boxBottomY,
      width: CONTENT_W,
      height: 3,
      color: COLORS.gold,
    });

    let ty = this.y - 18;
    for (const line of titleLines) {
      this.currentPage.drawText(line, {
        x: MARGIN_X + 12,
        y: ty,
        size: 12.5,
        font: this.fontBold,
        color: COLORS.white,
      });
      ty -= 16;
    }
    ty -= 2;
    for (const line of sumLines) {
      this.currentPage.drawText(line, {
        x: MARGIN_X + 12,
        y: ty,
        size: 8.8,
        font: this.fontReg,
        color: rgb(0.84, 0.89, 0.96),
      });
      ty -= 12;
    }

    this.y = boxBottomY - 14;
  }

  private renderBlock(block: KnowledgeBlock): void {
    switch (block.type) {
      case 'subheading':
        this.renderSubheading(block.title);
        break;
      case 'paragraph':
        this.renderParagraph(block.text);
        break;
      case 'bullets':
        this.renderBullets(block.title, block.items);
        break;
      case 'steps':
        this.renderSteps(block.title, block.steps);
        break;
      case 'callout':
        this.renderCallout(block.tone, block.title, block.lines);
        break;
      case 'table':
        this.renderTable(block.title, block.headers, block.colWidths, block.rows);
        break;
      case 'qa':
        this.renderQaCard(block.code, block.question, block.answer, block.aiNote);
        break;
      case 'objection':
        this.renderObjectionCard(block.code, block.customerSays, block.strategy, block.recommendedReply);
        break;
      case 'wa_template':
        this.renderWaTemplateCard(block.code, block.title, block.triggerCondition, block.message);
        break;
    }
  }

  private renderSubheading(title: string): void {
    const lines = wrapTextLines(this.fontBold, title, 10.5, CONTENT_W);
    const needed = lines.length * 14 + 14;
    this.ensureSpace(needed + 26); // Keep subheading attached to next block

    this.y -= 4;
    for (const line of lines) {
      this.currentPage.drawText(line, {
        x: MARGIN_X,
        y: this.y,
        size: 10.5,
        font: this.fontBold,
        color: COLORS.navy,
      });
      this.y -= 14;
    }
    this.currentPage.drawLine({
      start: { x: MARGIN_X, y: this.y + 8 },
      end: { x: MARGIN_X + CONTENT_W, y: this.y + 8 },
      thickness: 0.7,
      color: COLORS.slate200,
    });
    this.y -= 4;
  }

  private renderParagraph(text: string): void {
    const lines = wrapTextLines(this.fontReg, text, 9.2, CONTENT_W);
    for (const line of lines) {
      this.ensureSpace(14);
      if (line) {
        this.currentPage.drawText(line, {
          x: MARGIN_X,
          y: this.y,
          size: 9.2,
          font: this.fontReg,
          color: COLORS.slate900,
        });
      }
      this.y -= 13.5;
    }
    this.y -= 4;
  }

  private renderBullets(title: string | undefined, items: string[]): void {
    if (title) {
      const tLines = wrapTextLines(this.fontBold, title, 9.3, CONTENT_W);
      this.ensureSpace(tLines.length * 13.5 + 18);
      for (const line of tLines) {
        this.currentPage.drawText(line, {
          x: MARGIN_X,
          y: this.y,
          size: 9.3,
          font: this.fontBold,
          color: COLORS.slate900,
        });
        this.y -= 13.5;
      }
      this.y -= 2;
    }

    for (const item of items) {
      const lines = wrapTextLines(this.fontReg, item, 9.0, CONTENT_W - 18);
      const itemH = lines.length * 13 + 4;
      this.ensureSpace(itemH);

      // Clean dash marker
      this.currentPage.drawText('-', {
        x: MARGIN_X + 4,
        y: this.y,
        size: 9.5,
        font: this.fontBold,
        color: COLORS.blueDark,
      });

      for (const line of lines) {
        this.currentPage.drawText(line, {
          x: MARGIN_X + 16,
          y: this.y,
          size: 9.0,
          font: this.fontReg,
          color: COLORS.slate900,
        });
        this.y -= 13;
      }
      this.y -= 3;
    }
    this.y -= 4;
  }

  private renderSteps(
    title: string | undefined,
    steps: { stepTitle: string; detail: string }[]
  ): void {
    if (title) {
      const tLines = wrapTextLines(this.fontBold, title, 9.4, CONTENT_W);
      this.ensureSpace(tLines.length * 14 + 34);
      for (const line of tLines) {
        this.currentPage.drawText(line, {
          x: MARGIN_X,
          y: this.y,
          size: 9.4,
          font: this.fontBold,
          color: COLORS.blueDark,
        });
        this.y -= 14;
      }
      this.y -= 2;
    }

    steps.forEach((step, idx) => {
      const titleLines = wrapTextLines(
        this.fontBold,
        `${idx + 1}. ${step.stepTitle}`,
        9.1,
        CONTENT_W - 22
      );
      const detailLines = wrapTextLines(this.fontReg, step.detail, 8.8, CONTENT_W - 22);
      const boxH = 14 + titleLines.length * 12.8 + detailLines.length * 12.5 + 6;
      this.ensureSpace(boxH + 6);

      const boxBottomY = this.y - boxH;
      this.currentPage.drawRectangle({
        x: MARGIN_X,
        y: boxBottomY,
        width: CONTENT_W,
        height: boxH,
        color: COLORS.slate50,
        borderColor: COLORS.slate200,
        borderWidth: 0.7,
      });

      let ty = this.y - 13;
      for (const line of titleLines) {
        this.currentPage.drawText(line, {
          x: MARGIN_X + 10,
          y: ty,
          size: 9.1,
          font: this.fontBold,
          color: COLORS.navy,
        });
        ty -= 12.8;
      }
      ty -= 2;
      for (const line of detailLines) {
        this.currentPage.drawText(line, {
          x: MARGIN_X + 10,
          y: ty,
          size: 8.8,
          font: this.fontReg,
          color: COLORS.slate700,
        });
        ty -= 12.5;
      }

      this.y = boxBottomY - 6;
    });

    this.y -= 4;
  }

  private renderCallout(
    tone: 'info' | 'warning' | 'success' | 'rule',
    title: string,
    linesInput: string[]
  ): void {
    const palette = {
      info: { bg: COLORS.blueSoft, border: COLORS.blueBorder, titleColor: COLORS.blueDark },
      warning: { bg: COLORS.amberSoft, border: COLORS.amberBorder, titleColor: COLORS.amberDark },
      success: { bg: COLORS.emeraldSoft, border: COLORS.emeraldBorder, titleColor: COLORS.emeraldDark },
      rule: { bg: COLORS.roseSoft, border: COLORS.roseBorder, titleColor: COLORS.roseDark },
    }[tone];

    const titleLines = wrapTextLines(this.fontBold, title, 9.2, CONTENT_W - 22);
    const wrappedItems = linesInput.map((item) =>
      wrapTextLines(this.fontReg, item, 8.7, CONTENT_W - 22)
    );
    const totalBodyLines = wrappedItems.reduce((acc, arr) => acc + arr.length, 0);
    const boxH =
      14 +
      titleLines.length * 13 +
      totalBodyLines * 12.2 +
      Math.max(0, wrappedItems.length - 1) * 4 +
      10;

    this.ensureSpace(boxH + 10);

    const boxBottomY = this.y - boxH;
    this.currentPage.drawRectangle({
      x: MARGIN_X,
      y: boxBottomY,
      width: CONTENT_W,
      height: boxH,
      color: palette.bg,
      borderColor: palette.border,
      borderWidth: 1,
    });

    let ty = this.y - 14;
    for (const line of titleLines) {
      this.currentPage.drawText(line, {
        x: MARGIN_X + 11,
        y: ty,
        size: 9.2,
        font: this.fontBold,
        color: palette.titleColor,
      });
      ty -= 13;
    }
    ty -= 2;

    wrappedItems.forEach((itemLines, idx) => {
      for (const line of itemLines) {
        this.currentPage.drawText(line, {
          x: MARGIN_X + 11,
          y: ty,
          size: 8.7,
          font: this.fontReg,
          color: COLORS.slate900,
        });
        ty -= 12.2;
      }
      if (idx < wrappedItems.length - 1) {
        ty -= 4;
      }
    });

    this.y = boxBottomY - 10;
  }

  private renderTable(
    title: string | undefined,
    headers: string[],
    colWidthsWeight: number[],
    rows: string[][]
  ): void {
    const sumW = colWidthsWeight.reduce((a, b) => a + b, 0) || 100;
    const colWidths = colWidthsWeight.map((w) => (w / sumW) * CONTENT_W);

    const drawHeaderRow = () => {
      const headerWrapped = headers.map((h, i) =>
        wrapTextLines(this.fontBold, h, 8.4, colWidths[i] - 10)
      );
      const maxH = Math.max(...headerWrapped.map((a) => a.length), 1);
      const rowH = 12 + maxH * 11.2;
      this.ensureSpace(rowH + 24);

      const bottomY = this.y - rowH;
      this.currentPage.drawRectangle({
        x: MARGIN_X,
        y: bottomY,
        width: CONTENT_W,
        height: rowH,
        color: COLORS.navyLight,
        borderColor: COLORS.navy,
        borderWidth: 0.6,
      });

      let cx = MARGIN_X;
      headers.forEach((_h, idx) => {
        if (idx > 0) {
          this.currentPage.drawLine({
            start: { x: cx, y: this.y },
            end: { x: cx, y: bottomY },
            thickness: 0.5,
            color: rgb(0.28, 0.38, 0.58),
          });
        }
        let ty = this.y - 12;
        for (const line of headerWrapped[idx]) {
          this.currentPage.drawText(line, {
            x: cx + 5,
            y: ty,
            size: 8.4,
            font: this.fontBold,
            color: COLORS.white,
          });
          ty -= 11.2;
        }
        cx += colWidths[idx];
      });

      this.y = bottomY;
    };

    if (title) {
      const tLines = wrapTextLines(this.fontBold, title, 9.0, CONTENT_W);
      this.ensureSpace(tLines.length * 13 + 56);
      for (const line of tLines) {
        this.currentPage.drawText(line, {
          x: MARGIN_X,
          y: this.y,
          size: 9.0,
          font: this.fontBold,
          color: COLORS.slate700,
        });
        this.y -= 13;
      }
      this.y -= 2;
    }

    drawHeaderRow();

    rows.forEach((row, rIdx) => {
      const cellWrapped = headers.map((_h, cIdx) => {
        const font = cIdx === 0 ? this.fontBold : this.fontReg;
        return wrapTextLines(font, row[cIdx] ?? '-', 8.2, colWidths[cIdx] - 10);
      });
      const maxLines = Math.max(...cellWrapped.map((a) => a.length), 1);
      const rowH = 10 + maxLines * 11.2;

      if (this.y - rowH < BOTTOM_LIMIT_Y) {
        this.newPage();
        drawHeaderRow();
      }

      const bottomY = this.y - rowH;
      this.currentPage.drawRectangle({
        x: MARGIN_X,
        y: bottomY,
        width: CONTENT_W,
        height: rowH,
        color: rIdx % 2 === 1 ? COLORS.slate50 : COLORS.white,
        borderColor: COLORS.slate200,
        borderWidth: 0.55,
      });

      let cx = MARGIN_X;
      headers.forEach((_h, cIdx) => {
        if (cIdx > 0) {
          this.currentPage.drawLine({
            start: { x: cx, y: this.y },
            end: { x: cx, y: bottomY },
            thickness: 0.5,
            color: COLORS.slate200,
          });
        }
        const font = cIdx === 0 ? this.fontBold : this.fontReg;
        const textColor = cIdx === 0 ? COLORS.navy : COLORS.slate900;
        let ty = this.y - 11.5;
        for (const line of cellWrapped[cIdx]) {
          this.currentPage.drawText(line, {
            x: cx + 5,
            y: ty,
            size: 8.2,
            font,
            color: textColor,
          });
          ty -= 11.2;
        }
        cx += colWidths[cIdx];
      });

      this.y = bottomY;
    });

    this.y -= 12;
  }

  private renderQaCard(code: string, question: string, answer: string, aiNote?: string): void {
    const qLines = wrapTextLines(this.fontBold, `[${code}] T: ${question}`, 9.0, CONTENT_W - 20);
    const aLines = wrapTextLines(this.fontReg, `J: ${answer}`, 8.7, CONTENT_W - 20);
    const noteLines = aiNote
      ? wrapTextLines(this.fontBold, `Catatan CS AI: ${aiNote}`, 8.1, CONTENT_W - 20)
      : [];

    const boxH =
      12 +
      qLines.length * 12.6 +
      4 +
      aLines.length * 12.2 +
      (noteLines.length ? 4 + noteLines.length * 11.2 : 0) +
      8;
    this.ensureSpace(boxH + 6);

    const bottomY = this.y - boxH;
    this.currentPage.drawRectangle({
      x: MARGIN_X,
      y: bottomY,
      width: CONTENT_W,
      height: boxH,
      color: COLORS.white,
      borderColor: COLORS.slate200,
      borderWidth: 0.75,
    });

    let ty = this.y - 13;
    for (const line of qLines) {
      this.currentPage.drawText(line, {
        x: MARGIN_X + 10,
        y: ty,
        size: 9.0,
        font: this.fontBold,
        color: COLORS.blueDark,
      });
      ty -= 12.6;
    }
    ty -= 3;
    for (const line of aLines) {
      this.currentPage.drawText(line, {
        x: MARGIN_X + 10,
        y: ty,
        size: 8.7,
        font: this.fontReg,
        color: COLORS.slate900,
      });
      ty -= 12.2;
    }
    if (noteLines.length) {
      ty -= 3;
      for (const line of noteLines) {
        this.currentPage.drawText(line, {
          x: MARGIN_X + 10,
          y: ty,
          size: 8.1,
          font: this.fontBold,
          color: COLORS.emeraldDark,
        });
        ty -= 11.2;
      }
    }

    this.y = bottomY - 7;
  }

  private renderObjectionCard(
    code: string,
    customerSays: string,
    strategy: string,
    recommendedReply: string
  ): void {
    const cLines = wrapTextLines(
      this.fontBold,
      `[${code}] Keberatan Wali Murid: ${customerSays}`,
      9.0,
      CONTENT_W - 20
    );
    const sLines = wrapTextLines(
      this.fontBold,
      `Strategi CS AI: ${strategy}`,
      8.3,
      CONTENT_W - 20
    );
    const rLines = wrapTextLines(
      this.fontReg,
      `Contoh Balasan Direkomendasikan: ${recommendedReply}`,
      8.6,
      CONTENT_W - 20
    );

    const boxH =
      12 + cLines.length * 12.6 + 4 + sLines.length * 11.6 + 4 + rLines.length * 12.2 + 8;
    this.ensureSpace(boxH + 8);

    const bottomY = this.y - boxH;
    this.currentPage.drawRectangle({
      x: MARGIN_X,
      y: bottomY,
      width: CONTENT_W,
      height: boxH,
      color: COLORS.amberSoft,
      borderColor: COLORS.amberBorder,
      borderWidth: 0.85,
    });

    let ty = this.y - 13;
    for (const line of cLines) {
      this.currentPage.drawText(line, {
        x: MARGIN_X + 10,
        y: ty,
        size: 9.0,
        font: this.fontBold,
        color: COLORS.amberDark,
      });
      ty -= 12.6;
    }
    ty -= 3;
    for (const line of sLines) {
      this.currentPage.drawText(line, {
        x: MARGIN_X + 10,
        y: ty,
        size: 8.3,
        font: this.fontBold,
        color: COLORS.navy,
      });
      ty -= 11.6;
    }
    ty -= 3;
    for (const line of rLines) {
      this.currentPage.drawText(line, {
        x: MARGIN_X + 10,
        y: ty,
        size: 8.6,
        font: this.fontReg,
        color: COLORS.slate900,
      });
      ty -= 12.2;
    }

    this.y = bottomY - 8;
  }

  private renderWaTemplateCard(
    code: string,
    title: string,
    triggerCondition: string,
    message: string
  ): void {
    const hLines = wrapTextLines(this.fontBold, `[${code}] ${title}`, 9.1, CONTENT_W - 20);
    const trigLines = wrapTextLines(
      this.fontReg,
      `Kapan digunakan: ${triggerCondition}`,
      8.1,
      CONTENT_W - 20
    );
    const msgLines = wrapTextLines(this.fontReg, message, 8.5, CONTENT_W - 24);

    const headerBandH = 10 + hLines.length * 12.5 + trigLines.length * 11 + 4;
    const bodyBandH = 10 + msgLines.length * 11.8 + 8;
    const totalH = headerBandH + bodyBandH;

    this.ensureSpace(totalH + 8);

    const bottomY = this.y - totalH;
    // Outer card
    this.currentPage.drawRectangle({
      x: MARGIN_X,
      y: bottomY,
      width: CONTENT_W,
      height: totalH,
      color: COLORS.white,
      borderColor: COLORS.emeraldBorder,
      borderWidth: 0.9,
    });
    // Header tint
    this.currentPage.drawRectangle({
      x: MARGIN_X,
      y: this.y - headerBandH,
      width: CONTENT_W,
      height: headerBandH,
      color: COLORS.emeraldSoft,
    });
    this.currentPage.drawLine({
      start: { x: MARGIN_X, y: this.y - headerBandH },
      end: { x: MARGIN_X + CONTENT_W, y: this.y - headerBandH },
      thickness: 0.6,
      color: COLORS.emeraldBorder,
    });

    let ty = this.y - 12;
    for (const line of hLines) {
      this.currentPage.drawText(line, {
        x: MARGIN_X + 10,
        y: ty,
        size: 9.1,
        font: this.fontBold,
        color: COLORS.emeraldDark,
      });
      ty -= 12.5;
    }
    for (const line of trigLines) {
      this.currentPage.drawText(line, {
        x: MARGIN_X + 10,
        y: ty,
        size: 8.1,
        font: this.fontReg,
        color: COLORS.slate700,
      });
      ty -= 11;
    }

    ty = this.y - headerBandH - 13;
    for (const line of msgLines) {
      if (line) {
        this.currentPage.drawText(line, {
          x: MARGIN_X + 12,
          y: ty,
          size: 8.5,
          font: this.fontReg,
          color: COLORS.slate900,
        });
      }
      ty -= 11.8;
    }

    this.y = bottomY - 9;
  }

  private stampRunningHeadersAndFooters(): void {
    const totalPages = this.pages.length;
    const headerLeft = sanitizePdfText(
      `ATMA OSN 2026 - ${this.docSpec.docCode}`
    );
    const headerRightMap: Record<KnowledgeBaseDocId, string> = {
      'pendaftaran-final': 'Knowledge Base WA CS AI: Pendaftaran & Tiket Final',
      'pembayaran-exclusive-puspresnas': 'Knowledge Base WA CS AI: Pembayaran Exclusive Puspresnas',
      'panduan-cek-lolos-juara': 'Panduan Cek Lolos Penyisihan & Juara + WA CS AI',
      'panduan-pendaftaran-login-cbt-anticheat': 'Knowledge Base WA CS AI: Teknis CBT, Anti-Cheat & Troubleshooting',
      'kemitraan-sekolah-esertifikat-bonus-privasi': 'Knowledge Base WA CS AI: Sekolah, E-Sertifikat, Bonus & UU PDP',
    };
    const headerRight = sanitizePdfText(headerRightMap[this.docSpec.id]);

    this.pages.forEach((page, idx) => {
      const pageNum = idx + 1;

      if (pageNum > 1) {
        // Running header on pages 2..N
        page.drawText(headerLeft, {
          x: MARGIN_X,
          y: PAGE_H - 34,
          size: 7.6,
          font: this.fontBold,
          color: COLORS.slate500,
        });
        const rightW = this.fontReg.widthOfTextAtSize(headerRight, 7.6);
        page.drawText(headerRight, {
          x: PAGE_W - MARGIN_X - rightW,
          y: PAGE_H - 34,
          size: 7.6,
          font: this.fontReg,
          color: COLORS.slate500,
        });
        page.drawLine({
          start: { x: MARGIN_X, y: PAGE_H - 41 },
          end: { x: PAGE_W - MARGIN_X, y: PAGE_H - 41 },
          thickness: 0.6,
          color: COLORS.slate200,
        });
      }

      // Footer on ALL pages
      page.drawLine({
        start: { x: MARGIN_X, y: 38 },
        end: { x: PAGE_W - MARGIN_X, y: 38 },
        thickness: 0.6,
        color: COLORS.slate200,
      });
      page.drawText(
        sanitizePdfText('LKP Prestasi Nusantara | ATMA Olimpiade Siswa Nasional (OSN 2026) - Dokumen Resmi WA CS AI'),
        {
          x: MARGIN_X,
          y: 25,
          size: 7.4,
          font: this.fontReg,
          color: COLORS.slate500,
        }
      );
      const pageLabel = `Halaman ${pageNum} dari ${totalPages}`;
      const labelW = this.fontBold.widthOfTextAtSize(pageLabel, 7.6);
      page.drawText(pageLabel, {
        x: PAGE_W - MARGIN_X - labelW,
        y: 25,
        size: 7.6,
        font: this.fontBold,
        color: COLORS.navy,
      });
    });
  }
}

export function getKnowledgeDocSpec(
  docId: KnowledgeBaseDocId,
  cfg: KnowledgeDocConfigInput = {}
): KnowledgePdfDocument {
  if (docId === 'pembayaran-exclusive-puspresnas') {
    return buildExclusivePuspresnasKnowledgeDoc(cfg);
  }
  if (docId === 'panduan-cek-lolos-juara') {
    return buildCekLolosJuaraKnowledgeDoc(cfg);
  }
  if (docId === 'panduan-pendaftaran-login-cbt-anticheat') {
    return buildTeknisCbtAntiCheatKnowledgeDoc(cfg);
  }
  if (docId === 'kemitraan-sekolah-esertifikat-bonus-privasi') {
    return buildSekolahSertifikatPrivasiKnowledgeDoc(cfg);
  }
  return buildPendaftaranFinalKnowledgeDoc(cfg);
}

export async function generateWaCsAiKnowledgePdf(
  docId: KnowledgeBaseDocId,
  cfg: KnowledgeDocConfigInput = {}
): Promise<{ pdfBytes: Uint8Array; spec: KnowledgePdfDocument; pageCount: number }> {
  const spec = getKnowledgeDocSpec(docId, cfg);
  const builder = new EditorialPdfBuilder(spec);
  const pdfBytes = await builder.build();
  const parsed = await PDFDocument.load(pdfBytes);
  return {
    pdfBytes,
    spec,
    pageCount: parsed.getPageCount(),
  };
}

export function getKnowledgeBaseCatalogMeta(cfg: KnowledgeDocConfigInput = {}) {
  const docs = [
    buildPendaftaranFinalKnowledgeDoc(cfg),
    buildExclusivePuspresnasKnowledgeDoc(cfg),
    buildCekLolosJuaraKnowledgeDoc(cfg),
    buildTeknisCbtAntiCheatKnowledgeDoc(cfg),
    buildSekolahSertifikatPrivasiKnowledgeDoc(cfg),
  ];

  const pathMap: Record<KnowledgeBaseDocId, string> = {
    'pendaftaran-final': '/api/knowledge-base/wa-cs-ai/pendaftaran-final.pdf',
    'pembayaran-exclusive-puspresnas': '/api/knowledge-base/wa-cs-ai/pembayaran-exclusive-puspresnas.pdf',
    'panduan-cek-lolos-juara': '/api/knowledge-base/wa-cs-ai/panduan-cek-lolos-juara.pdf',
    'panduan-pendaftaran-login-cbt-anticheat':
      '/api/knowledge-base/wa-cs-ai/panduan-pendaftaran-login-cbt-anticheat.pdf',
    'kemitraan-sekolah-esertifikat-bonus-privasi':
      '/api/knowledge-base/wa-cs-ai/kemitraan-sekolah-esertifikat-bonus-privasi.pdf',
  };

  return docs.map((doc) => {
    const inlineUrl = pathMap[doc.id];
    return {
      id: doc.id,
      docCode: doc.docCode,
      version: doc.version,
      issuedDate: doc.issuedDate,
      fileName: doc.fileName,
      title: doc.title,
      subtitle: doc.subtitle,
      downloadUrl: `${inlineUrl}?download=1`,
      inlineUrl,
      keyFacts: doc.keyFacts,
      chapters: doc.chapters.map((ch) => ({
        number: ch.number,
        title: ch.title,
        summary: ch.summary,
      })),
    };
  });
}
