import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  INSTALL_BANNER_DISMISSED_KEY,
  dismissInstallBannerStorage,
  isIosDevice,
  isPhoneOrTablet,
  isStandaloneMode,
  shouldShowInstallBanner,
  wasInstallBannerDismissed
} from './install-banner';

type NavStub = Navigator & { standalone?: boolean };

function stubMatchMedia(matches: Record<string, boolean>) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) =>
      ({
        matches: matches[query] === true,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn()
      }) as MediaQueryList
  });
}

function stubNavigator(partial: Partial<NavStub>) {
  Object.defineProperty(window, 'navigator', {
    configurable: true,
    value: { ...window.navigator, ...partial }
  });
}

describe('install banner helpers', () => {
  beforeEach(() => {
    localStorage.clear();
    stubMatchMedia({});
    stubNavigator({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X)',
      platform: 'MacIntel',
      maxTouchPoints: 0,
      standalone: false
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('detects standalone display modes and iOS standalone', () => {
    stubMatchMedia({ '(display-mode: standalone)': true });
    expect(isStandaloneMode()).toBe(true);

    stubMatchMedia({});
    stubNavigator({ standalone: true });
    expect(isStandaloneMode()).toBe(true);

    stubNavigator({ standalone: false });
    stubMatchMedia({ '(display-mode: fullscreen)': true });
    expect(isStandaloneMode()).toBe(true);

    stubMatchMedia({});
    expect(isStandaloneMode()).toBe(false);
  });

  it('detects iPhone and iPad desktop mode', () => {
    stubNavigator({ userAgent: 'iPhone', platform: 'iPhone', maxTouchPoints: 5 });
    expect(isIosDevice()).toBe(true);

    stubNavigator({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X)',
      platform: 'MacIntel',
      maxTouchPoints: 5
    });
    expect(isIosDevice()).toBe(true);

    stubNavigator({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X)',
      platform: 'MacIntel',
      maxTouchPoints: 0
    });
    expect(isIosDevice()).toBe(false);
  });

  it('detects phones and tablets from UA or coarse pointer', () => {
    stubNavigator({ userAgent: 'Android Mobile', platform: 'Linux armv8l', maxTouchPoints: 5 });
    expect(isPhoneOrTablet()).toBe(true);

    stubNavigator({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X)',
      platform: 'MacIntel',
      maxTouchPoints: 0
    });
    stubMatchMedia({ '(pointer: coarse)': true, '(hover: none)': true });
    expect(isPhoneOrTablet()).toBe(true);

    stubMatchMedia({});
    expect(isPhoneOrTablet()).toBe(false);
  });

  it('persists dismiss in localStorage', () => {
    expect(wasInstallBannerDismissed()).toBe(false);
    dismissInstallBannerStorage();
    expect(localStorage.getItem(INSTALL_BANNER_DISMISSED_KEY)).toBe('1');
    expect(wasInstallBannerDismissed()).toBe(true);
  });

  it('shows only when not standalone, not dismissed, and phone or prompt', () => {
    stubNavigator({ userAgent: 'Android Mobile', platform: 'Linux armv8l', maxTouchPoints: 5 });
    expect(shouldShowInstallBanner(false)).toBe(true);

    stubNavigator({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X)',
      platform: 'MacIntel',
      maxTouchPoints: 0
    });
    expect(shouldShowInstallBanner(false)).toBe(false);
    expect(shouldShowInstallBanner(true)).toBe(true);

    dismissInstallBannerStorage();
    expect(shouldShowInstallBanner(true)).toBe(false);

    localStorage.clear();
    stubMatchMedia({ '(display-mode: standalone)': true });
    expect(shouldShowInstallBanner(true)).toBe(false);
  });
});
