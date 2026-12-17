import type { DiaryAPI } from '../shared/model';

declare global {
  interface Window {
    eziDiary: DiaryAPI;
  }
}
