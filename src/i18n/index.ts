import ko from './ko.json';
import en from './en.json';
import vi from './vi.json';

export type Messages = typeof ko;
export const messages = { ko, en, vi } satisfies Record<string, Messages>;
export const locales = { ko: 'ko-KR', en: 'en-US', vi: 'vi-VN' };
export const languageNames = { ko: '한국어', en: 'English', vi: 'Tiếng Việt' };
