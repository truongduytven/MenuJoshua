'use client';

import React from 'react';
import Image from 'next/image';
import { Sparkles, Dices, Route, Swords, Radar } from 'lucide-react';
import { soundManager } from '@/lib/audio';

interface HeroBannerProps {
  onOpenPicker: () => void;
  onOpenTournament: () => void;
  onOpenRoutePlanner: () => void;
  onOpenNearbyRadar: () => void;
  onOpenAddModal: () => void;
  restaurantCount: number;
}

export function HeroBanner({
  onOpenPicker,
  onOpenTournament,
  onOpenRoutePlanner,
  onOpenNearbyRadar,
  onOpenAddModal,
  restaurantCount,
}: HeroBannerProps) {
  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[var(--color-primary)] to-[var(--color-secondary)] text-white shadow-xl shadow-[var(--color-primary)]/20 p-6 sm:p-10 mb-8 border border-white/20">
      {/* Decorative background food elements & glowing blobs */}
      <div className="absolute -top-12 -right-12 w-56 h-56 rounded-full bg-white/15 blur-2xl pointer-events-none" />
      <div className="absolute -bottom-12 -left-12 w-56 h-56 rounded-full bg-black/10 blur-2xl pointer-events-none" />

      {/* Featured Logo Mascot Graphic */}
      <div className="absolute top-1/2 -translate-y-1/2 right-4 lg:right-10 w-44 h-44 md:w-56 md:h-56 lg:w-64 lg:h-64 rounded-3xl overflow-hidden shadow-2xl shadow-black/30 border-4 border-white/30 hidden sm:flex items-center justify-center bg-stone-900/20 backdrop-blur-xs transform hover:rotate-2 hover:scale-105 transition-all duration-500 z-0">
        <Image
          src="/logo.png"
          alt="Ăn Gì Hôm Nay Mascot Logo"
          width={256}
          height={256}
          className="w-full h-full object-cover"
          priority
        />
      </div>

      {/* Floating appetizing stickers */}
      <div className="absolute top-3 right-52 text-2xl sm:text-3xl select-none animate-float-food hidden lg:block pointer-events-none">
        🍜
      </div>
      <div className="absolute bottom-3 right-64 text-2xl sm:text-3xl select-none animate-float-food [animation-delay:1.5s] hidden lg:block pointer-events-none">
        🍕
      </div>

      <div className="relative z-10 max-w-xl">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-xs font-extrabold uppercase tracking-wider mb-3 text-white border border-white/20">
          <Sparkles className="w-3.5 h-3.5" />
          Quyết định trong 3 giây
        </div>

        <h2 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight leading-tight text-white mb-3">
          Hôm nay ăn gì?
        </h2>

        <p className="text-sm sm:text-base text-white/90 font-medium leading-relaxed mb-6">
          Không còn đau đầu nghĩ món hay tranh luận với hội bạn. Bấm nút để ứng dụng chọn ngay cho bạn quán ăn hoàn hảo hôm nay!
        </p>

        {/* Primary CTA Buttons - Unified 2x2 Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            {
              key: 'picker',
              label: 'Quay ngẫu nhiên chọn quán!',
              Icon: Dices,
              iconHover: 'group-hover:rotate-180 group-hover:scale-110 duration-500',
              disabled: restaurantCount === 0,
              onClick: onOpenPicker,
            },
            {
              key: 'tournament',
              label: 'Đấu loại 1v1',
              Icon: Swords,
              iconHover: 'group-hover:rotate-12 group-hover:scale-110 duration-300',
              disabled: restaurantCount < 2,
              onClick: onOpenTournament,
            },
            {
              key: 'route',
              label: 'Đề xuất lộ trình',
              Icon: Route,
              iconHover: 'group-hover:translate-x-1 group-hover:-rotate-6 group-hover:scale-110 duration-300',
              disabled: restaurantCount === 0,
              onClick: onOpenRoutePlanner,
            },
            {
              key: 'radar',
              label: 'Radar quanh đây',
              Icon: Radar,
              iconHover: 'group-hover:rotate-90 group-hover:scale-110 duration-500',
              disabled: restaurantCount === 0,
              onClick: onOpenNearbyRadar,
            },
          ].map(({ key, label, Icon, iconHover, disabled, onClick }) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                soundManager.playClick();
                onClick();
              }}
              disabled={disabled}
              className="group w-full px-4 py-3.5 sm:py-4 rounded-2xl bg-white text-[var(--color-primary)] hover:bg-white/95 border border-white/80 font-black text-sm shadow-lg hover:shadow-2xl hover:shadow-white/30 transform hover:-translate-y-0.5 active:translate-y-0 active:scale-95 transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none whitespace-nowrap cursor-pointer"
            >
              <Icon
                className={`w-5 h-5 shrink-0 text-[var(--color-primary)] transition-transform ${iconHover}`}
              />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {restaurantCount === 0 && (
          <div className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-white/90 bg-black/20 px-3 py-1.5 rounded-xl border border-white/10">
            <span>Danh sách chưa có quán nào. Hãy thêm quán trước nhé!</span>
            <button
              onClick={onOpenAddModal}
              className="underline font-bold text-white hover:text-white/80"
            >
              Thêm quán ngay
            </button>
          </div>
        )}
      </div>
    </div>
  );
}



