'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Route,
  Sparkles,
  MapPin,
  Tag,
  Clock,
  Navigation,
  RefreshCw,
  SlidersHorizontal,
  CheckCircle2,
  CircleDot,
  Utensils,
  Heart,
  ArrowDown,
  ChevronDown,
  Eye,
  AlertCircle,
} from 'lucide-react';
import {
  Restaurant,
  RoutePreference,
  RouteStyle,
  RouteSuggestRequest,
  SuggestedRoute,
} from '@/types/restaurant';
import { suggestRouteApi } from '@/lib/api';
import { DEFAULT_PROVINCE_ID, PROVINCES, getProvinceLabel } from '@/lib/provinces';
import { getCategoryMeta } from '@/lib/categories';
import { buildGoogleMapsMultiStopUrl } from '@/lib/gmaps-parser';
import { getStoredLastRoute, saveStoredLastRoute } from '@/lib/storage';
import { soundManager } from '@/lib/audio';

interface RoutePlannerModalProps {
  isOpen: boolean;
  restaurants: Restaurant[];
  defaultProvince?: string;
  onClose: () => void;
  onViewRestaurant: (restaurant: Restaurant) => void;
  onToggleEaten: (id: string) => void;
}

const STYLE_OPTIONS: {
  id: RouteStyle;
  title: string;
  desc: string;
  emoji: string;
}[] = [
  {
    id: 'combo-day',
    title: 'Trọn buổi đi chơi',
    desc: 'Ăn chính / lẩu nướng → Nước / ăn vặt → Vui chơi',
    emoji: '🎯',
  },
  {
    id: 'food-tour',
    title: 'Food Tour ăn vặt',
    desc: 'Chuỗi món ăn vặt & đồ uống liên hoàn gần nhau',
    emoji: '🍢',
  },
  {
    id: 'date-night',
    title: 'Hẹn hò buổi tối',
    desc: 'Lẩu nướng / món ngon + chill cafe hoặc giải trí',
    emoji: '🌙',
  },
  {
    id: 'smart-random',
    title: 'Ngẫu nhiên thuận đường',
    desc: 'Phối hợp đa dạng, ưu tiên các quán sát nhau nhất',
    emoji: '🧭',
  },
];

const PREFERENCE_OPTIONS: { id: RoutePreference; label: string }[] = [
  { id: 'all', label: 'Tất cả quán' },
  { id: 'uneaten', label: 'Ưu tiên chưa thử' },
  { id: 'favorite', label: 'Ưu tiên yêu thích ❤️' },
];

export function RoutePlannerModal({
  isOpen,
  restaurants,
  defaultProvince,
  onClose,
  onViewRestaurant,
  onToggleEaten,
}: RoutePlannerModalProps) {
  const [province, setProvince] = useState<string>(DEFAULT_PROVINCE_ID);
  const [stopsCount, setStopsCount] = useState<2 | 3 | 4>(3);
  const [style, setStyle] = useState<RouteStyle>('combo-day');
  const [preference, setPreference] = useState<RoutePreference>('all');
  const [note, setNote] = useState('');

  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeRoute, setActiveRoute] = useState<SuggestedRoute | null>(null);
  const [viewStep, setViewStep] = useState<'form' | 'result'>('form');

  const restaurantMap = useMemo(
    () => new Map(restaurants.map((r) => [r.id, r])),
    [restaurants]
  );

  const provinceCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of restaurants) {
      const p = r.province || DEFAULT_PROVINCE_ID;
      counts[p] = (counts[p] || 0) + 1;
    }
    return counts;
  }, [restaurants]);

  useEffect(() => {
    if (!isOpen) return;

    setError(null);
    const initialProv =
      defaultProvince && defaultProvince !== 'all' ? defaultProvince : DEFAULT_PROVINCE_ID;
    setProvince(initialProv);

    const cached = getStoredLastRoute();
    if (
      cached &&
      cached.stops.length > 0 &&
      cached.stops.every((s) => restaurantMap.has(s.restaurantId))
    ) {
      setActiveRoute(cached);
      setProvince(cached.request?.province || initialProv);
      setStopsCount(cached.request?.stopsCount || 3);
      setStyle(cached.request?.style || 'combo-day');
      setPreference(cached.request?.preference || 'all');
      setNote(cached.request?.note || '');
      setViewStep('result');
    } else {
      setActiveRoute(null);
      setViewStep('form');
    }
  }, [isOpen, defaultProvince, restaurantMap]);

  if (!isOpen) return null;

  const generateRoute = async (overrideRequest?: RouteSuggestRequest) => {
    if (isGenerating) return;
    setError(null);
    setIsGenerating(true);
    soundManager.playClick();

    const payload: RouteSuggestRequest = overrideRequest || {
      province,
      stopsCount,
      style,
      preference,
      ...(note.trim() ? { note: note.trim() } : {}),
    };

    try {
      const suggested = await suggestRouteApi(payload);
      setActiveRoute(suggested);
      saveStoredLastRoute(suggested);
      setViewStep('result');
      soundManager.playSuccessChime();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Không thể đề xuất lộ trình lúc này.';
      setError(message);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSwapStop = (stepOrder: number) => {
    if (!activeRoute) return;
    const currentStop = activeRoute.stops.find((s) => s.stepOrder === stepOrder);
    if (!currentStop) return;

    const usedIds = new Set(activeRoute.stops.map((s) => s.restaurantId));
    const currentRes = restaurantMap.get(currentStop.restaurantId);
    const targetProvince = activeRoute.request.province;

    let pool = restaurants.filter(
      (r) =>
        !usedIds.has(r.id) &&
        (targetProvince === 'all' || (r.province || DEFAULT_PROVINCE_ID) === targetProvince)
    );

    if (pool.length === 0) {
      pool = restaurants.filter((r) => !usedIds.has(r.id));
    }

    if (pool.length === 0) return;

    // Prefer same category if available, otherwise any unused candidate
    const sameCatPool = currentRes
      ? pool.filter((r) => r.category === currentRes.category)
      : [];
    const finalPool = sameCatPool.length > 0 ? sameCatPool : pool;
    const replacement = finalPool[Math.floor(Math.random() * finalPool.length)];
    const catMeta = getCategoryMeta(replacement.category);

    soundManager.playClick();
    const updatedRoute: SuggestedRoute = {
      ...activeRoute,
      stops: activeRoute.stops.map((stop) =>
        stop.stepOrder === stepOrder
          ? {
              ...stop,
              restaurantId: replacement.id,
              roleLabel: catMeta.label,
              reason: `Đã đổi sang ${replacement.name} (${catMeta.shortLabel})${
                replacement.address ? ` tại ${replacement.address}` : ''
              }.`,
            }
          : stop
      ),
    };

    setActiveRoute(updatedRoute);
    saveStoredLastRoute(updatedRoute);
  };

  const resolvedStops =
    activeRoute?.stops
      .map((stop) => ({
        stop,
        restaurant: restaurantMap.get(stop.restaurantId),
      }))
      .filter((entry): entry is { stop: typeof entry.stop; restaurant: Restaurant } =>
        Boolean(entry.restaurant)
      ) || [];

  const googleMapsRouteUrl = buildGoogleMapsMultiStopUrl(
    resolvedStops.map((s) => ({
      name: s.restaurant.name,
      address: s.restaurant.address,
      latitude: s.restaurant.latitude,
      longitude: s.restaurant.longitude,
    }))
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-pop-in overflow-y-auto"
      onClick={() => {
        if (!isGenerating) onClose();
      }}
    >
      <div
        className="relative w-full max-w-2xl bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl shadow-2xl overflow-hidden my-4 max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--color-border)] flex items-center justify-between bg-[var(--color-surface-subtle)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-[var(--color-primary)] text-white flex items-center justify-center shadow-xs shrink-0">
              <Route className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black text-[var(--color-text-primary)] truncate">
                AI Đề Xuất Lộ Trình Đi Ăn &amp; Chơi
              </h2>
              <p className="text-[11px] text-[var(--color-text-secondary)] truncate">
                Tự động ghép các quán thuận đường từ danh sách của bạn • Xe máy Google Maps
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isGenerating}
            onClick={() => {
              soundManager.playClick();
              onClose();
            }}
            className="w-8 h-8 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] text-stone-400 hover:text-[var(--color-text-primary)] flex items-center justify-center shrink-0 ml-2 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5">
          {viewStep === 'form' ? (
            <>
              {/* Province & Stops Count */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-[var(--color-text-primary)] mb-1.5">
                    Tỉnh / Thành phố
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-[var(--color-primary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={province}
                      onChange={(e) => setProvince(e.target.value)}
                      className="w-full appearance-none pl-10 pr-9 py-2.5 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] text-xs sm:text-sm font-bold text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary-light)] cursor-pointer"
                    >
                      <option value="all">Tất cả tỉnh thành ({restaurants.length})</option>
                      {PROVINCES.map((prov) => {
                        const count = provinceCounts[prov.id] || 0;
                        return (
                          <option key={prov.id} value={prov.id}>
                            {count > 0 ? `${prov.label} (${count})` : prov.label}
                          </option>
                        );
                      })}
                    </select>
                    <ChevronDown className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--color-text-primary)] mb-1.5">
                    Số điểm dừng (Chặng)
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {([2, 3, 4] as const).map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => {
                          soundManager.playClick();
                          setStopsCount(count);
                        }}
                        className={`py-2.5 rounded-2xl text-xs font-black border transition-all cursor-pointer ${
                          stopsCount === count
                            ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)] shadow-xs'
                            : 'bg-[var(--color-surface)] text-[var(--color-text-secondary)] border-[var(--color-border)] hover:border-[var(--color-primary)]'
                        }`}
                      >
                        {count} chặng
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Route Style */}
              <div>
                <label className="block text-xs font-bold text-[var(--color-text-primary)] mb-2">
                  Phong cách lộ trình
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {STYLE_OPTIONS.map((opt) => {
                    const isSelected = style === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          soundManager.playClick();
                          setStyle(opt.id);
                        }}
                        className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'border-[var(--color-primary)] bg-[var(--color-primary-light)]/50 ring-2 ring-[var(--color-primary-light)]'
                            : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-primary)]'
                        }`}
                      >
                        <div className="flex items-center gap-2 font-black text-xs text-[var(--color-text-primary)]">
                          <span>{opt.emoji}</span>
                          <span>{opt.title}</span>
                        </div>
                        <p className="text-[11px] text-[var(--color-text-secondary)] mt-1 leading-snug">
                          {opt.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Preference */}
              <div>
                <label className="block text-xs font-bold text-[var(--color-text-primary)] mb-2">
                  Ưu tiên chọn quán
                </label>
                <div className="flex flex-wrap gap-2">
                  {PREFERENCE_OPTIONS.map((opt) => {
                    const isSelected = preference === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          soundManager.playClick();
                          setPreference(opt.id);
                        }}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)] shadow-xs'
                            : 'bg-[var(--color-surface)] text-[var(--color-text-secondary)] border-[var(--color-border)] hover:border-[var(--color-primary)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Note */}
              <div>
                <label className="block text-xs font-bold text-[var(--color-text-primary)] mb-1.5">
                  Khu vực mong muốn / Ghi chú thêm cho AI (tùy chọn)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ví dụ: Ưu tiên khu Thủ Đức hoặc Bình Thạnh, đi tối từ 18h..."
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] text-xs sm:text-sm text-[var(--color-text-primary)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary-light)]"
                />
              </div>

              {error && (
                <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-xs font-bold text-rose-500 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {activeRoute && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setViewStep('result')}
                    className="text-xs font-bold text-[var(--color-primary)] hover:underline"
                  >
                    ← Quay lại xem lộ trình vừa tạo gần nhất
                  </button>
                </div>
              )}
            </>
          ) : (
            /* RESULT TIMELINE VIEW */
            <div className="space-y-4">
              {activeRoute && (
                <>
                  {/* Route Header Card */}
                  <div className="p-4 rounded-2xl bg-gradient-to-br from-[var(--color-primary)]/15 to-[var(--color-secondary)]/15 border border-[var(--color-primary)]/25 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[var(--color-primary)]">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Lộ trình AI gợi ý ({resolvedStops.length} chặng)</span>
                    </div>
                    <h3 className="text-base sm:text-lg font-black text-[var(--color-text-primary)]">
                      {activeRoute.title}
                    </h3>
                    <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
                      {activeRoute.summary}
                    </p>
                  </div>

                  {activeRoute.relaxedFilterNote && (
                    <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs font-semibold text-amber-700 dark:text-amber-300 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{activeRoute.relaxedFilterNote}</span>
                    </div>
                  )}

                  {error && (
                    <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-xs font-bold text-rose-500 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  {/* Stops Timeline */}
                  <div className="space-y-2.5">
                    {resolvedStops.map(({ stop, restaurant }, idx) => {
                      const catMeta = getCategoryMeta(restaurant.category);
                      return (
                        <React.Fragment key={`${stop.stepOrder}-${restaurant.id}`}>
                          <div className="p-3.5 rounded-2xl bg-[var(--color-surface-subtle)] border border-[var(--color-border)] space-y-3">
                            {/* Top meta row */}
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="px-2.5 py-1 rounded-full bg-[var(--color-primary)] text-white text-[11px] font-black">
                                  Chặng {idx + 1}
                                </span>
                                <span className="text-xs font-extrabold text-[var(--color-text-primary)]">
                                  {stop.roleLabel}
                                </span>
                              </div>

                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--color-text-secondary)] bg-[var(--color-surface)] px-2.5 py-1 rounded-full border border-[var(--color-border)]">
                                <Clock className="w-3 h-3 text-[var(--color-primary)]" />
                                {stop.suggestedTime}
                              </span>
                            </div>

                            {/* Restaurant Card Inner */}
                            <div className="flex gap-3">
                              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden bg-[var(--color-surface)] border border-[var(--color-border)] shrink-0">
                                {restaurant.imageUrl ? (
                                  <img
                                    src={restaurant.imageUrl}
                                    alt={restaurant.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-orange-400">
                                    <Utensils className="w-6 h-6" />
                                  </div>
                                )}
                              </div>

                              <div className="flex-1 min-w-0 space-y-1">
                                <div className="flex items-start justify-between gap-2">
                                  <h4 className="font-black text-sm sm:text-base text-[var(--color-text-primary)] line-clamp-1">
                                    {restaurant.name}
                                  </h4>
                                  {restaurant.isFavorite && (
                                    <Heart className="w-4 h-4 text-rose-500 fill-current shrink-0" />
                                  )}
                                </div>

                                <p className="text-xs text-[var(--color-text-secondary)] flex items-start gap-1 line-clamp-2">
                                  <MapPin className="w-3.5 h-3.5 text-stone-400 shrink-0 mt-0.5" />
                                  <span>{restaurant.address || 'Chưa cập nhật địa chỉ'}</span>
                                </p>

                                {/* Province & Category badges below address */}
                                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-[var(--color-primary-light)] text-[var(--color-primary)] border border-[var(--color-primary)]/15">
                                    <MapPin className="w-2.5 h-2.5 shrink-0" />
                                    {getProvinceLabel(restaurant.province)}
                                  </span>
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${catMeta.badgeClass}`}
                                  >
                                    <Tag className="w-2.5 h-2.5 shrink-0" />
                                    {catMeta.label}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <p className="text-xs text-[var(--color-text-secondary)] italic bg-[var(--color-surface)] px-3 py-2 rounded-xl border border-[var(--color-border)]">
                              💡 {stop.reason}
                            </p>

                            {/* Quick per-stop actions */}
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleSwapStop(stop.stepOrder)}
                                  className="px-2.5 py-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-primary)] text-[11px] font-bold text-[var(--color-text-primary)] flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  <RefreshCw className="w-3 h-3 text-[var(--color-primary)]" />
                                  <span>Đổi quán</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    soundManager.playClick();
                                    onViewRestaurant(restaurant);
                                  }}
                                  className="px-2.5 py-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-primary)] text-[11px] font-bold text-[var(--color-text-primary)] flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  <Eye className="w-3 h-3 text-stone-400" />
                                  <span>Chi tiết</span>
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  soundManager.playClick();
                                  onToggleEaten(restaurant.id);
                                }}
                                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border flex items-center gap-1 transition-colors cursor-pointer ${
                                  restaurant.eaten
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30'
                                    : 'bg-[var(--color-surface)] text-[var(--color-text-secondary)] border-[var(--color-border)] hover:border-emerald-500'
                                }`}
                              >
                                {restaurant.eaten ? (
                                  <>
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>Đã ăn</span>
                                  </>
                                ) : (
                                  <>
                                    <CircleDot className="w-3 h-3 text-orange-500" />
                                    <span>Đánh dấu đã ăn</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>

                          {/* Connector between stops */}
                          {idx < resolvedStops.length - 1 && (
                            <div className="flex items-center gap-2 pl-4 text-[11px] font-semibold text-[var(--color-text-muted)]">
                              <ArrowDown className="w-4 h-4 text-[var(--color-primary)] shrink-0" />
                              <span>
                                {stop.travelTip || 'Di chuyển xe máy sang chặng tiếp theo'}
                              </span>
                            </div>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 sm:px-6 border-t border-[var(--color-border)] bg-[var(--color-surface-subtle)] flex flex-wrap items-center justify-between gap-2.5">
          {viewStep === 'form' ? (
            <>
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => {
                  soundManager.playClick();
                  onClose();
                }}
                className="px-4 py-2.5 rounded-xl border border-[var(--color-border)] text-xs font-bold text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)] whitespace-nowrap shrink-0"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={isGenerating || restaurants.length === 0}
                onClick={() => generateRoute()}
                className="btn-primary px-5 py-2.5 text-xs sm:text-sm font-black flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-4 h-4" />
                <span>{isGenerating ? 'AI đang xếp lộ trình...' : 'Đề xuất lộ trình ngay'}</span>
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={() => {
                    soundManager.playClick();
                    setViewStep('form');
                  }}
                  className="px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-subtle)] text-xs font-bold text-[var(--color-text-primary)] flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Chỉnh bộ lọc</span>
                </button>
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={() => generateRoute(activeRoute?.request)}
                  className="px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-primary)] text-xs font-bold text-[var(--color-primary)] flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
                  <span>{isGenerating ? 'Đang tạo...' : 'Tạo lại'}</span>
                </button>
              </div>

              <a
                href={googleMapsRouteUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => soundManager.playSuccessChime()}
                className="btn-primary px-5 py-2.5 text-xs sm:text-sm font-black flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <Navigation className="w-4 h-4" />
                <span>Mở lộ trình Google Maps</span>
              </a>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
