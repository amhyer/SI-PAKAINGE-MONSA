import { describe, it, expect } from 'vitest';
import {
  GALLERY_CATEGORIES,
  SCHOOL_ACTIVITY_GALLERY_ITEMS,
  filterSchoolGalleryItems,
} from '../components/SchoolActivityGallery';

describe('SchoolActivityGallery transparency data & filtering', () => {
  it('provides four curated school activity photos with complete transparency metadata', () => {
    expect(SCHOOL_ACTIVITY_GALLERY_ITEMS).toHaveLength(4);
    for (const item of SCHOOL_ACTIVITY_GALLERY_ITEMS) {
      expect(item.id).toBeTruthy();
      expect(item.title).toBeTruthy();
      expect(item.summary).toBeTruthy();
      expect(item.location).toBeTruthy();
      expect(item.schedule).toBeTruthy();
      expect(item.transparencyNote).toBeTruthy();
      expect(item.image).toBeTruthy();
      expect(item.alt).toBeTruthy();
    }
  });

  it('filters gallery items accurately by category and returns all for "all"', () => {
    expect(filterSchoolGalleryItems(SCHOOL_ACTIVITY_GALLERY_ITEMS, 'all')).toHaveLength(4);
    expect(filterSchoolGalleryItems(SCHOOL_ACTIVITY_GALLERY_ITEMS, 'pembelajaran')).toHaveLength(1);
    expect(filterSchoolGalleryItems(SCHOOL_ACTIVITY_GALLERY_ITEMS, 'karakter')).toHaveLength(1);
    expect(filterSchoolGalleryItems(SCHOOL_ACTIVITY_GALLERY_ITEMS, 'literasi')).toHaveLength(1);
    expect(filterSchoolGalleryItems(SCHOOL_ACTIVITY_GALLERY_ITEMS, 'kemitraan')).toHaveLength(1);

    const definedCategoryIds = new Set(GALLERY_CATEGORIES.map((c) => c.id));
    for (const item of SCHOOL_ACTIVITY_GALLERY_ITEMS) {
      expect(definedCategoryIds.has(item.category)).toBe(true);
    }
  });
});
