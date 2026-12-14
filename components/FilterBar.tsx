'use client';

import React, { useState } from 'react';
import {
  Search,
  LayoutGrid,
  Layers,
  MapPin,
  Tag,
  ChevronDown,
  SlidersHorizontal,
  RotateCcw,
  Heart,
  CheckCircle2,
  CircleDot,
  X,
} from 'lucide-react';
import { soundManager } from '@/lib/audio';
import { PROVINCES, getProvinceLabel } from '@/lib/provinces';
import { CATEGORIES, getCategoryMeta } from '@/lib/categories';

export type StatusFilter = 'all' | 'uneaten' | 'eaten' | 'favorite';

interface FilterBarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  selectedProvince: string;
  onProvinceChange: (provinceId: string) => void;
  provinceCounts?: Record<string, number>;
  selectedCategory: string;
  onCategoryChange: (categoryId: string) => void;
  categoryCounts?: Record<string, number>;
  selectedStatus: StatusFilter;
  onStatusChange: (status: StatusFilter) => void;
  viewMode: 'grid' | 'flashcard';
  onViewModeChange: (mode: 'grid' | 'flashcard') => void;
  onResetFilters: () => void;
}

const STATUS_OPTIONS: { id: StatusFilter; label: string; icon?: React.ReactNode }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'uneaten', label: 'Chưa ăn', icon: <CircleDot className="w-3.5 h-3.5 text-orange-500" /> },
  { id: 'eaten', label: 'Đã ăn', icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> },
  { id: 'favorite', label: 'Yêu thích', icon: <Heart className="w-3.5 h-3.5 text-rose-500 fill-current" /> },
];

export function FilterBar({
  searchQuery,
  onSearchChange,
  selectedProvince,
  onProvinceChange,
  provinceCounts,
  selectedCategory,
  onCategoryChange,
  categoryCounts,
  selectedStatus,
  onStatusChange,
  viewMode,
  onViewModeChange,
  onResetFilters,
}: FilterBarProps) {
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  const activeFilterCount =
    (selectedProvince !== 'all' ? 1 : 0) +
    (selectedCategory !== 'all' ? 1 : 0) +
    (selectedStatus !== 'all' ? 1 : 0);

  const hasAnyFilter = activeFilterCount > 0 || Boolean(searchQuery.trim());

  const renderProvinceSelect = (fullWidthMobile = false) => (
    <div className={`relative ${fullWidthMobile ? 'w-full' : 'sm:min-w-[235px]'}`}>
      <MapPin className="w-4 h-4 text-[var(--color-primary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      <select
        aria-label="Lọc theo tỉnh thành"
        value={selectedProvince}
        onChange={(e) => {
          soundManager.playClick();
          onProvinceChange(e.target.value);
        }}
        className="w-full appearance-none pl-10 pr-9 py-2.5 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] text-xs sm:text-sm font-bold text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary-light)] transition-all shadow-xs cursor-pointer"
      >
        <option value="all">Tất cả tỉnh thành</option>
        {PROVINCES.map((prov) => {
          const count = provinceCounts?.[prov.id] || 0;
          return (
            <option key={prov.id} value={prov.id}>
              {count > 0 ? `${prov.label} (${count})` : prov.label}
            </option>
          );
        })}
      </select>
      <ChevronDown className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
    </div>
  );

  const renderCategorySelect = (fullWidthMobile = false) => (
    <div className={`relative ${fullWidthMobile ? 'w-full' : 'sm:min-w-[215px]'}`}>
      <Tag className="w-4 h-4 text-[var(--color-primary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      <select
        aria-label="Lọc theo phân loại quán"
        value={selectedCategory}
        onChange={(e) => {
          soundManager.playClick();
          onCategoryChange(e.target.value);
        }}
        className="w-full appearance-none pl-10 pr-9 py-2.5 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] text-xs sm:text-sm font-bold text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary-light)] transition-all shadow-xs cursor-pointer"
      >
        <option value="all">Tất cả phân loại</option>
        {CATEGORIES.map((cat) => {
          const count = categoryCounts?.[cat.id] || 0;
          return (
            <option key={cat.id} value={cat.id}>
              {count > 0 ? `${cat.label} (${count})` : cat.label}
            </option>
          );
        })}
      </select>
      <ChevronDown className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
    </div>
  );

  const renderStatusPills = () => (
    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
      {STATUS_OPTIONS.map((opt) => {
        const isActive = selectedStatus === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => {
              soundManager.playClick();
              onStatusChange(opt.id);
            }}
            className={`shrink-0 px-3 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              isActive
                ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)] shadow-xs'
                : 'bg-[var(--color-surface)] text-[var(--color-text-secondary)] border-[var(--color-border)] hover:border-[var(--color-primary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            {!isActive && opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-3 mb-6">
      {/* Row 1: Search Input + Mobile Filter Button + View Mode Switcher */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
        <div className="flex items-center gap-2 flex-1">
          {/* Search input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Tìm tên quán, địa chỉ, ghi chú..."
              className="w-full pl-10 pr-9 py-2.5 sm:py-3 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] text-sm text-[var(--color-text-primary)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary-light)] transition-all shadow-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 bg-stone-100 dark:bg-stone-800 rounded-full w-6 h-6 flex items-center justify-center"
              >
                ✕
              </button>
            )}
          </div>

          {/* Mobile Filter Toggle Button */}
          <button
            type="button"
            onClick={() => {
              soundManager.playClick();
              setShowMobileFilters((prev) => !prev);
            }}
            className={`sm:hidden shrink-0 px-3.5 py-2.5 rounded-2xl border text-xs font-black flex items-center gap-1.5 transition-all shadow-xs ${
              showMobileFilters || activeFilterCount > 0
                ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
                : 'bg-[var(--color-surface)] text-[var(--color-text-primary)] border-[var(--color-border)]'
            }`}
            aria-expanded={showMobileFilters}
            aria-label="Mở bộ lọc trên mobile"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Lọc</span>
            {activeFilterCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] leading-none bg-white text-[var(--color-primary)] font-black">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* View Mode Segmented Switcher */}
        <div className="inline-flex items-center p-1 rounded-2xl bg-[var(--color-surface-subtle)] border-2 border-[var(--color-border)] shadow-xs shrink-0">
          <button
            type="button"
            onClick={() => {
              soundManager.playClick();
              onViewModeChange('grid');
            }}
            className={`flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
              viewMode === 'grid'
                ? 'bg-[var(--color-surface)] text-[var(--color-primary)] shadow-sm border border-[var(--color-border)]'
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
            title="Xem toàn bộ quán theo dạng lưới"
          >
            <LayoutGrid className="w-4 h-4 text-[var(--color-primary)]" />
            <span>Dạng Lưới</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundManager.playClick();
              onViewModeChange('flashcard');
            }}
            className={`flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
              viewMode === 'flashcard'
                ? 'bg-[var(--color-primary)] text-white shadow-md shadow-[var(--color-primary)]/25'
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
            title="Lướt xem từng quán dạng Flashcard Quizlet, chạm đúp để thả tim"
          >
            <Layers className="w-4 h-4" />
            <span>Thẻ Quizlet</span>
            <span className="w-2 h-2 rounded-full bg-white animate-pulse ml-0.5" />
          </button>
        </div>
      </div>

      {/* Mobile Quick Status Bar + Active Filter Chips (always accessible on mobile) */}
      <div className="sm:hidden space-y-2">
        {renderStatusPills()}

        {!showMobileFilters && (selectedProvince !== 'all' || selectedCategory !== 'all') && (
          <div className="flex flex-wrap items-center gap-1.5">
            {selectedProvince !== 'all' && (
              <button
                type="button"
                onClick={() => onProvinceChange('all')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[var(--color-primary-light)] text-[var(--color-primary)] border border-[var(--color-primary)]/20"
              >
                <MapPin className="w-3 h-3" />
                <span>{getProvinceLabel(selectedProvince)}</span>
                <X className="w-3 h-3" />
              </button>
            )}
            {selectedCategory !== 'all' && (
              <button
                type="button"
                onClick={() => onCategoryChange('all')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[var(--color-surface-subtle)] text-[var(--color-text-primary)] border border-[var(--color-border)]"
              >
                <Tag className="w-3 h-3 text-[var(--color-primary)]" />
                <span>{getCategoryMeta(selectedCategory).label}</span>
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        )}

        {/* Mobile Expandable Filter Panel */}
        {showMobileFilters && (
          <div className="p-3.5 rounded-2xl bg-[var(--color-surface-subtle)] border border-[var(--color-border)] space-y-2.5 animate-pop-in">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-[var(--color-text-primary)] flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                Bộ lọc quán ăn
              </span>
              {hasAnyFilter && (
                <button
                  type="button"
                  onClick={() => {
                    soundManager.playClick();
                    onResetFilters();
                  }}
                  className="text-[11px] font-bold text-[var(--color-primary)] flex items-center gap-1 hover:underline"
                >
                  <RotateCcw className="w-3 h-3" />
                  Đặt lại
                </button>
              )}
            </div>
            {renderProvinceSelect(true)}
            {renderCategorySelect(true)}
          </div>
        )}
      </div>

      {/* Desktop / Tablet Row 2: Full-width Filter Bar (no truncation) */}
      <div className="hidden sm:flex flex-wrap items-center gap-2.5">
        {renderProvinceSelect(false)}
        {renderCategorySelect(false)}
        <div className="flex-1 flex flex-wrap items-center justify-between gap-2 min-w-[240px]">
          {renderStatusPills()}
          {hasAnyFilter && (
            <button
              type="button"
              onClick={() => {
                soundManager.playClick();
                onResetFilters();
              }}
              className="px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-subtle)] text-xs font-bold text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Đặt lại</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
