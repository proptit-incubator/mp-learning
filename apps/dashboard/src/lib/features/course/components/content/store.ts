import { ContentType } from '@cio/utils/constants/content';
import { writable } from 'svelte/store';

export const contentCreateStore = writable({
  open: false,
  sectionId: '',
  initialType: ContentType.Section
});

export const contentCreateStoreUtils = {
  openContentUnit: (sectionId: string) => {
    contentCreateStore.set({
      open: true,
      sectionId,
      initialType: ContentType.Lesson
    });
  },
  openSection: () => {
    contentCreateStore.set({
      open: true,
      sectionId: '',
      initialType: ContentType.Section
    });
  },
  openDefault: () => {
    contentCreateStore.set({
      open: true,
      sectionId: '',
      initialType: ContentType.Lesson
    });
  },
  close: () => {
    contentCreateStore.set({
      open: false,
      sectionId: '',
      initialType: ContentType.Lesson
    });
  }
};

export const contentEditingStore = writable<string | undefined>(undefined);
