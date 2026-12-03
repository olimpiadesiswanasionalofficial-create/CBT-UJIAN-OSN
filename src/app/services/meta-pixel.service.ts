import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import {
  DEFAULT_META_PIXEL_ID,
  FINAL_TICKET_PRICE_IDR,
  buildAddToCartParams,
  buildCompleteRegistrationParams,
  buildInitiateCheckoutParams,
  buildPurchaseEventKey,
  buildPurchaseParams,
  buildViewContentParams
} from './meta-pixel-events';

export interface MetaPixelEventRecord {
  id: string;
  timestamp: string;
  eventName: string;
  params: Record<string, any>;
}

@Injectable({
  providedIn: 'root'
})
export class MetaPixelService {
  private readonly platformId = inject(PLATFORM_ID);
  readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly pixelId = signal<string>(DEFAULT_META_PIXEL_ID);
  readonly isEnabled = signal<boolean>(true);
  readonly eventHistory = signal<MetaPixelEventRecord[]>([]);

  private viewContentTracked = false;
  private initializedPixelIds = new Set<string>();
  private trackedPurchaseKeys = new Set<string>();

  constructor() {
    if (this.isBrowser) {
      const hadBootFbq = typeof (window as any).fbq === 'function';
      if (hadBootFbq) {
        this.initializedPixelIds.add(DEFAULT_META_PIXEL_ID);
      }
      this.ensureBasePixelSnippet();
    }
  }

  /**
   * Inject or verify the standard Meta Pixel base script
   */
  ensureBasePixelSnippet(): void {
    if (!this.isBrowser) return;

    const w = window as any;
    if (!w.fbq) {
      /* eslint-disable */
      const n: any = (w.fbq = function () {
        n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
      });
      if (!w._fbq) w._fbq = n;
      n.push = n;
      n.loaded = true;
      n.version = '2.0';
      n.queue = [];
      const t = document.createElement('script');
      t.async = true;
      t.src = 'https://connect.facebook.net/en_US/fbevents.js';
      const s = document.getElementsByTagName('script')[0];
      if (s && s.parentNode) {
        s.parentNode.insertBefore(t, s);
      } else {
        document.head.appendChild(t);
      }
      /* eslint-enable */
    }
  }

  /**
   * Initialize or update Meta Pixel with given Pixel ID
   */
  init(pixelId?: string, enabled = true): void {
    if (!this.isBrowser) return;

    this.isEnabled.set(enabled);
    const cleanId = (pixelId || '').trim();
    if (cleanId) {
      this.pixelId.set(cleanId);
    }

    if (!enabled) {
      return;
    }

    this.ensureBasePixelSnippet();
    const effectiveId = this.pixelId() || DEFAULT_META_PIXEL_ID;
    const w = window as any;

    if (w.fbq && !this.initializedPixelIds.has(effectiveId)) {
      try {
        w.fbq('init', effectiveId);
        w.fbq('track', 'PageView');
        this.initializedPixelIds.add(effectiveId);
      } catch (err) {
        console.warn('[MetaPixel] init error:', err);
      }
    }

    // Auto-track ViewContent once on first page visit when enabled
    if (!this.viewContentTracked) {
      this.trackViewContent({
        content_name: 'Portal CBT Olimpiade Siswa Nasional',
        source: 'Kunjungan Website / Portal Beranda'
      });
    }
  }

  /**
   * Generic event tracker
   */
  track(eventName: string, params: Record<string, any> = {}, force = false): void {
    if (!this.isBrowser) return;
    if (!this.isEnabled() && !force) return;

    const eventId = 'EVT-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6);
    const record: MetaPixelEventRecord = {
      id: eventId,
      timestamp: new Date().toLocaleTimeString('id-ID', { hour12: false }),
      eventName,
      params
    };

    // Update signal for Admin event monitor
    this.eventHistory.update(prev => [record, ...prev].slice(0, 30));

    const w = window as any;
    if (typeof w.fbq === 'function') {
      try {
        w.fbq('track', eventName, params, { eventID: eventId });
      } catch (err) {
        console.warn(`[MetaPixel] Error tracking ${eventName}:`, err);
      }
    }

    // Informative console log with colored badge
    console.info(
      `%c[Meta Pixel]%c ${eventName}`,
      'background: #1877F2; color: white; font-weight: bold; padding: 2px 6px; border-radius: 4px;',
      'background: #0f172a; color: #38bdf8; font-weight: bold; padding: 2px 6px; border-radius: 4px;',
      params
    );
  }

  /**
   * 1. ViewContent: When someone visits the website
   */
  trackViewContent(customParams?: Record<string, any>): void {
    if (!this.isBrowser) return;
    if (!this.isEnabled()) return;
    this.viewContentTracked = true;
    this.track('ViewContent', buildViewContentParams(customParams));
  }

  /**
   * 2. CompleteRegistration: When someone registers / batch registers successfully
   */
  trackCompleteRegistration(customParams?: Record<string, any>): void {
    this.track('CompleteRegistration', buildCompleteRegistrationParams(customParams));
  }

  /**
   * 3. InitiateCheckout: When student tries to access locked final and clicks "Salin No. Rek"
   */
  trackInitiateCheckout(customParams?: Record<string, any>): void {
    this.track('InitiateCheckout', buildInitiateCheckoutParams(customParams));
  }

  /**
   * 4. AddToCart: When student clicks "Konfirmasi Bukti Transfer"
   */
  trackAddToCart(customParams?: Record<string, any>): void {
    this.track('AddToCart', buildAddToCartParams(customParams));
  }

  /**
   * 5. Purchase: When student obtains access to Babak Final (Nominal IDR 99.000)
   */
  trackPurchase(
    value = FINAL_TICKET_PRICE_IDR,
    currency = 'IDR',
    customParams?: Record<string, any>
  ): void {
    const isDemo = Boolean(customParams?.['demo']);
    const dedupToken = customParams?.['token'];
    const dedupStage = customParams?.['stage'] || 'Babak Final';
    if (!isDemo && dedupToken) {
      const key = buildPurchaseEventKey(dedupToken, dedupStage);
      if (this.trackedPurchaseKeys.has(key)) {
        return;
      }
      this.trackedPurchaseKeys.add(key);
    }

    this.track('Purchase', buildPurchaseParams(value, currency, customParams));
  }
}
