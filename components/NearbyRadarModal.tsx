'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Radar,
  Crosshair,
  MapPin,
  Navigation,
  Dices,
  Tag,
  Utensils,
  CheckCircle2,
  CircleDot,
  Heart,
  Eye,
  Loader2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { Restaurant } from '@/types/restaurant';
import {
  GeoPoint,
  calculateBearingDegrees,
  calculateDistanceKm,
  formatDistance,
} from '@/lib/geo';
import { CATEGORIES, DEFAULT_CATEGORY_ID, getCategoryMeta } from '@/lib/categories';
import { getRestaurantMapsUrl } from '@/lib/gmaps-parser';
import { resolveGoogleMapsApi } from '@/lib/api';
import { soundManager } from '@/lib/audio';

interface NearbyRadarModalProps {
  isOpen: boolean;
  restaurants: Restaurant[];
  onClose: () => void;
  onViewRestaurant: (restaurant: Restaurant) => void;
  onPickRandomWinner: (restaurant: Restaurant) => void;
}

interface RadarEntry {
  restaurant: Restaurant;
  distanceKm: number;
  bearingDeg: number;
}

const RADIUS_OPTIONS = [1, 3, 5, 10] as const;

const CATEGORY_DOT_COLORS: Record<string, string> = {
  'mon-chinh': '#F59E0B',
  'lau-nuong': '#F43F5E',
  'an-vat': '#10B981',
  'quan-nuoc': '#0EA5E9',
  'vui-choi': '#8B5CF6',
  khac: '#78716C',
};

export function NearbyRadarModal({
  isOpen,
  restaurants,
  onClose,
  onViewRestaurant,
  onPickRandomWinner,
}: NearbyRadarModalProps) {
  const [anchorPoint, setAnchorPoint] = useState<GeoPoint | null>(null);
  const [anchorLabel, setAnchorLabel] = useState<string>('');
  const [anchorMode, setAnchorMode] = useState<'gps' | 'link'>('gps');

  const [radiusKm, setRadiusKm] = useState<number>(3);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [onlyUneaten, setOnlyUneaten] = useState<boolean>(false);

  const [isLocating, setIsLocating] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [customMapInput, setCustomMapInput] = useState('');
  const [isResolvingCustom, setIsResolvingCustom] = useState(false);

  const triggerScanAnimation = (playClick = true) => {
    setIsScanning(true);
    if (playClick) soundManager.playClick();
    setTimeout(() => {
      setIsScanning(false);
    }, 850);
  };

  const requestGpsLocation = (playClick = false) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError('Trình duyệt không hỗ trợ định vị GPS. Hãy dán link Google Maps làm tâm.');
      return;
    }

    setLocationError(null);
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        setAnchorMode('gps');
        setAnchorPoint({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
        setAnchorLabel(
          `Vị trí của bạn (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`
        );
        triggerScanAnimation(playClick);
      },
      (err) => {
        setIsLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocationError(
            'Bạn đã từ chối quyền vị trí. Hãy cấp quyền GPS hoặc dán link Google Maps làm tâm quét.'
          );
        } else {
          setLocationError(
            'Không lấy được GPS hiện tại. Hãy thử lại hoặc dán link Google Maps làm tâm quét.'
          );
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  useEffect(() => {
    if (!isOpen) return;
    setLocationError(null);
    setSelectedId(null);
    if (anchorMode === 'gps' && !anchorPoint) {
      requestGpsLocation(false);
    } else if (anchorPoint) {
      triggerScanAnimation(false);
    }
  }, [isOpen]);

  const geocodedRestaurants = useMemo(
    () =>
      restaurants.filter(
        (r) =>
          typeof r.latitude === 'number' &&
          typeof r.longitude === 'number' &&
          Number.isFinite(r.latitude) &&
          Number.isFinite(r.longitude)
      ),
    [restaurants]
  );

  const nearbyEntries: RadarEntry[] = useMemo(() => {
    if (!anchorPoint) return [];

    const entries: RadarEntry[] = [];
    for (const r of geocodedRestaurants) {
      if (categoryFilter !== 'all' && (r.category || DEFAULT_CATEGORY_ID) !== categoryFilter) {
        continue;
      }
      if (onlyUneaten && r.eaten) continue;

      const point = { latitude: r.latitude!, longitude: r.longitude! };
      const distanceKm = calculateDistanceKm(anchorPoint, point);
      if (distanceKm <= radiusKm) {
        entries.push({
          restaurant: r,
          distanceKm,
          bearingDeg: calculateBearingDegrees(anchorPoint, point),
        });
      }
    }

    entries.sort((a, b) => a.distanceKm - b.distanceKm);
    return entries;
  }, [geocodedRestaurants, anchorPoint, radiusKm, categoryFilter, onlyUneaten]);

  // Auto-select nearest entry when results change
  useEffect(() => {
    if (nearbyEntries.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !nearbyEntries.some((e) => e.restaurant.id === selectedId)) {
      setSelectedId(nearbyEntries[0].restaurant.id);
    }
  }, [nearbyEntries, selectedId]);

  if (!isOpen) return null;

  const handleUseMyGps = () => {
    soundManager.playClick();
    requestGpsLocation(false);
  };

  const handleResolveCustomAnchor = async () => {
    const trimmed = customMapInput.trim();
    if (!trimmed || isResolvingCustom) return;

    setLocationError(null);
    setIsResolvingCustom(true);
    try {
      const resolved = await resolveGoogleMapsApi(trimmed);
      if (resolved.latitude === undefined || resolved.longitude === undefined) {
        throw new Error('Không tìm thấy tọa độ từ link hoặc địa điểm này.');
      }
      setAnchorMode('link');
      setAnchorPoint({ latitude: resolved.latitude, longitude: resolved.longitude });
      setAnchorLabel(resolved.suggestedName || resolved.address || 'Điểm mốc từ Google Maps');
      triggerScanAnimation();
    } catch (err: unknown) {
      setLocationError(
        err instanceof Error ? err.message : 'Không lấy được tọa độ từ link này.'
      );
    } finally {
      setIsResolvingCustom(false);
    }
  };

  const handlePickRandomNearby = () => {
    if (nearbyEntries.length === 0) return;
    soundManager.playSuccessChime();
    const chosen = nearbyEntries[Math.floor(Math.random() * nearbyEntries.length)];
    onClose();
    onPickRandomWinner(chosen.restaurant);
  };

  const activeEntry =
    nearbyEntries.find((e) => e.restaurant.id === selectedId) || nearbyEntries[0] || null;

  // Radar SVG geometry (viewBox 0 0 300 300, center 150, 150, max radius 126)
  const CENTER = 150;
  const MAX_R = 124;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-pop-in overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[22px] shadow-2xl overflow-hidden my-4 max-h-[94vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--color-border)] flex items-center justify-between bg-[var(--color-surface-subtle)]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-[12px] bg-[var(--color-primary)] text-white flex items-center justify-center shadow-xs shrink-0">
              <Radar className={`w-4 h-4 ${isScanning ? 'animate-spin' : ''}`} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black text-[var(--color-text-primary)] truncate">
                Radar Quán Quanh Đây
              </h2>
              <p className="text-xs text-[var(--color-text-secondary)] truncate">
                {isLocating ? (
                  'Đang xác định vị trí GPS của bạn...'
                ) : anchorPoint ? (
                  <>
                    Tìm thấy <strong className="text-[var(--color-primary)]">{nearbyEntries.length}</strong> quán trong bán kính {radiusKm} km quanh {anchorLabel}
                  </>
                ) : (
                  'Chọn vị trí của bạn (GPS) hoặc dán link Google Maps làm tâm quét'
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              soundManager.playClick();
              onClose();
            }}
            className="w-8 h-8 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] text-stone-400 hover:text-[var(--color-text-primary)] flex items-center justify-center shrink-0 ml-2"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
          {/* Location & Controls Bar */}
          <div className="p-3.5 rounded-[16px] bg-[var(--color-surface-subtle)] border border-[var(--color-border)] space-y-3">
            {/* Row 1: 2 Anchor options (GPS vs Paste Google Maps link) */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <button
                type="button"
                disabled={isLocating}
                onClick={handleUseMyGps}
                className={`px-4 py-2 rounded-[10px] text-xs font-black border flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  anchorMode === 'gps' && anchorPoint
                    ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
                    : 'bg-[var(--color-surface)] text-[var(--color-primary)] border-[var(--color-primary)]/40 hover:border-[var(--color-primary)]'
                }`}
              >
                {isLocating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Crosshair className="w-3.5 h-3.5" />
                )}
                <span>{isLocating ? 'Đang lấy GPS...' : 'Vị trí của tôi (GPS)'}</span>
              </button>

              <div className="flex-1 flex items-center gap-1.5 min-w-0">
                <input
                  type="text"
                  value={customMapInput}
                  onChange={(e) => setCustomMapInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleResolveCustomAnchor();
                    }
                  }}
                  placeholder="Hoặc dán link Google Maps làm tâm quét..."
                  className="flex-1 min-w-0 px-3 py-2 rounded-[10px] bg-[var(--color-surface)] border border-[var(--color-border)] text-xs text-[var(--color-text-primary)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-[var(--color-primary)]"
                />
                <button
                  type="button"
                  disabled={!customMapInput.trim() || isResolvingCustom}
                  onClick={handleResolveCustomAnchor}
                  className={`px-3.5 py-2 rounded-[10px] border text-xs font-black whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 transition-all ${
                    anchorMode === 'link' && anchorPoint
                      ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
                      : 'bg-[var(--color-surface)] border-[var(--color-border)] hover:border-[var(--color-primary)] text-[var(--color-primary)]'
                  }`}
                >
                  {isResolvingCustom ? 'Đang tìm...' : 'Đặt tâm'}
                </button>
              </div>
            </div>

            {/* Row 2: Radius + Category & Status Filters */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap">
                <span className="text-[11px] font-bold text-[var(--color-text-muted)] whitespace-nowrap mr-0.5">
                  Bán kính:
                </span>
                {RADIUS_OPTIONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setRadiusKm(r);
                      triggerScanAnimation();
                    }}
                    className={`px-3 py-1.5 rounded-[10px] text-xs font-black border transition-all cursor-pointer whitespace-nowrap ${
                      radiusKm === r
                        ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
                        : 'bg-[var(--color-surface)] text-[var(--color-text-secondary)] border-[var(--color-border)] hover:border-[var(--color-primary)]'
                    }`}
                  >
                    {r} km
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <select
                  aria-label="Lọc phân loại trên radar"
                  value={categoryFilter}
                  onChange={(e) => {
                    soundManager.playClick();
                    setCategoryFilter(e.target.value);
                  }}
                  className="flex-1 sm:flex-initial min-w-[140px] px-3 py-2 rounded-[10px] bg-[var(--color-surface)] border border-[var(--color-border)] text-xs font-bold text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-primary)] cursor-pointer"
                >
                  <option value="all">Mọi phân loại</option>
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.shortLabel}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    soundManager.playClick();
                    setOnlyUneaten((prev) => !prev);
                  }}
                  className={`px-3 py-2 rounded-[10px] text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer ${
                    onlyUneaten
                      ? 'bg-orange-500 text-white border-orange-500'
                      : 'bg-[var(--color-surface)] text-[var(--color-text-secondary)] border-[var(--color-border)] hover:border-[var(--color-primary)]'
                  }`}
                >
                  Chưa thử
                </button>
              </div>
            </div>

            {locationError && (
              <p className="text-xs font-semibold text-rose-500 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{locationError}</span>
              </p>
            )}
          </div>

          {/* Main Grid: Interactive Radar + Nearest List */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Radar Visual */}
            <div className="lg:col-span-6 flex flex-col items-center p-4 rounded-[16px] bg-[var(--color-surface-subtle)] border border-[var(--color-border)] space-y-3">
              <div className="relative w-full max-w-[300px] aspect-square">
                <svg viewBox="0 0 300 300" className="w-full h-full overflow-visible">
                  <defs>
                    <radialGradient id="radarBgGrad" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="var(--color-primary)" stopOpacity="0.16" />
                      <stop offset="100%" stopColor="var(--color-primary)" stopOpacity="0.03" />
                    </radialGradient>
                    <linearGradient id="radarSweepGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="var(--color-primary)" stopOpacity="0.45" />
                      <stop offset="100%" stopColor="var(--color-primary)" stopOpacity="0" />
                    </linearGradient>
                  </defs>

                  {/* Outer Radar Background */}
                  <circle
                    cx={CENTER}
                    cy={CENTER}
                    r={MAX_R}
                    fill="url(#radarBgGrad)"
                    stroke="var(--color-border)"
                    strokeWidth="1.5"
                  />

                  {/* Concentric Rings */}
                  {[0.33, 0.66, 1].map((ratio, i) => {
                    const r = MAX_R * ratio;
                    const ringKm = (radiusKm * ratio).toFixed(radiusKm < 3 && ratio < 1 ? 1 : 0);
                    return (
                      <g key={i}>
                        <circle
                          cx={CENTER}
                          cy={CENTER}
                          r={r}
                          fill="none"
                          stroke="var(--color-primary)"
                          strokeOpacity="0.22"
                          strokeDasharray={ratio < 1 ? '4 4' : undefined}
                          strokeWidth="1"
                        />
                        <text
                          x={CENTER + 4}
                          y={CENTER - r + 11}
                          fill="var(--color-text-muted)"
                          fontSize="9"
                          fontWeight="700"
                        >
                          {ringKm}km
                        </text>
                      </g>
                    );
                  })}

                  {/* Crosshair Axes */}
                  <line
                    x1={CENTER}
                    y1={CENTER - MAX_R}
                    x2={CENTER}
                    y2={CENTER + MAX_R}
                    stroke="var(--color-primary)"
                    strokeOpacity="0.18"
                    strokeWidth="1"
                  />
                  <line
                    x1={CENTER - MAX_R}
                    y1={CENTER}
                    x2={CENTER + MAX_R}
                    y2={CENTER}
                    stroke="var(--color-primary)"
                    strokeOpacity="0.18"
                    strokeWidth="1"
                  />

                  {/* Compass Directions */}
                  <text x={CENTER} y={14} textAnchor="middle" fill="var(--color-text-muted)" fontSize="10" fontWeight="800">
                    Bắc
                  </text>
                  <text x={CENTER} y={295} textAnchor="middle" fill="var(--color-text-muted)" fontSize="10" fontWeight="800">
                    Nam
                  </text>
                  <text x={290} y={CENTER + 3} textAnchor="end" fill="var(--color-text-muted)" fontSize="10" fontWeight="800">
                    Đông
                  </text>
                  <text x={10} y={CENTER + 3} textAnchor="start" fill="var(--color-text-muted)" fontSize="10" fontWeight="800">
                    Tây
                  </text>

                  {/* Animated Radar Sweep Wedge */}
                  <g>
                    <animateTransform
                      attributeName="transform"
                      type="rotate"
                      from={`0 ${CENTER} ${CENTER}`}
                      to={`360 ${CENTER} ${CENTER}`}
                      dur={isScanning ? '0.85s' : '8s'}
                      repeatCount="indefinite"
                    />
                    <path
                      d={`M ${CENTER} ${CENTER} L ${CENTER} ${CENTER - MAX_R} A ${MAX_R} ${MAX_R} 0 0 1 ${
                        CENTER + MAX_R * Math.sin(Math.PI / 3)
                      } ${CENTER - MAX_R * Math.cos(Math.PI / 3)} Z`}
                      fill="url(#radarSweepGrad)"
                    />
                  </g>

                  {/* Center Anchor Pulse */}
                  <circle cx={CENTER} cy={CENTER} r="8" fill="var(--color-primary)" fillOpacity="0.25" />
                  <circle cx={CENTER} cy={CENTER} r="4.5" fill="var(--color-primary)" stroke="#ffffff" strokeWidth="1.5" />

                  {/* Restaurant Blips */}
                  {nearbyEntries.map((entry) => {
                    const ratio = Math.min(0.95, Math.max(0.08, entry.distanceKm / radiusKm));
                    const rad = ((entry.bearingDeg - 90) * Math.PI) / 180;
                    const x = CENTER + MAX_R * ratio * Math.cos(rad);
                    const y = CENTER + MAX_R * ratio * Math.sin(rad);
                    const isSelected = entry.restaurant.id === activeEntry?.restaurant.id;
                    const color =
                      CATEGORY_DOT_COLORS[entry.restaurant.category || 'khac'] || '#FF6B35';

                    return (
                      <g
                        key={entry.restaurant.id}
                        className="cursor-pointer"
                        onClick={() => {
                          soundManager.playClick();
                          setSelectedId(entry.restaurant.id);
                        }}
                      >
                        {isSelected && (
                          <circle
                            cx={x}
                            cy={y}
                            r="11"
                            fill={color}
                            fillOpacity="0.28"
                            stroke={color}
                            strokeWidth="1.5"
                          />
                        )}
                        <circle
                          cx={x}
                          cy={y}
                          r={isSelected ? '6' : '4.5'}
                          fill={color}
                          stroke="#ffffff"
                          strokeWidth="1.5"
                        />
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Selected Pin Spotlight Card */}
              {activeEntry ? (
                <div className="w-full p-3 rounded-[14px] bg-[var(--color-surface)] border border-[var(--color-border)] flex items-center gap-3">
                  <div className="w-16 h-16 rounded-[12px] overflow-hidden bg-stone-900 shrink-0">
                    {activeEntry.restaurant.imageUrl ? (
                      <img
                        src={activeEntry.restaurant.imageUrl}
                        alt={activeEntry.restaurant.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-orange-400">
                        <Utensils className="w-5 h-5" />
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-[8px] bg-[var(--color-primary)] text-white text-[10px] font-black shrink-0">
                        {formatDistance(activeEntry.distanceKm)}
                      </span>
                      <h4 className="font-black text-xs sm:text-sm text-[var(--color-text-primary)] truncate">
                        {activeEntry.restaurant.name}
                      </h4>
                    </div>
                    <p className="text-[11px] text-[var(--color-text-secondary)] truncate mt-0.5">
                      {activeEntry.restaurant.address || 'Chưa có địa chỉ'}
                    </p>
                    <div className="flex items-center gap-2 mt-1.5">
                      <button
                        type="button"
                        onClick={() => onViewRestaurant(activeEntry.restaurant)}
                        className="text-[11px] font-bold text-[var(--color-text-primary)] hover:text-[var(--color-primary)] flex items-center gap-1"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Chi tiết</span>
                      </button>
                      <span className="text-stone-400">•</span>
                      <a
                        href={getRestaurantMapsUrl(activeEntry.restaurant)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-bold text-[var(--color-primary)] hover:underline flex items-center gap-1"
                      >
                        <Navigation className="w-3 h-3" />
                        <span>Chỉ đường</span>
                      </a>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="w-full p-3 rounded-[14px] bg-[var(--color-surface)] border border-[var(--color-border)] text-center text-xs text-[var(--color-text-muted)]">
                  {isLocating
                    ? 'Đang xác định tọa độ GPS của bạn...'
                    : !anchorPoint
                      ? 'Chưa có tâm quét. Bấm "Vị trí của tôi (GPS)" hoặc dán link Google Maps để bắt đầu.'
                      : `Không có quán nào trong bán kính ${radiusKm} km. Thử tăng bán kính lên 5 km hoặc 10 km nhé.`}
                </div>
              )}
            </div>

            {/* Nearest Restaurants List */}
            <div className="lg:col-span-6 space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-black text-[var(--color-text-primary)]">
                  Danh sách từ gần đến xa ({nearbyEntries.length})
                </span>
                <span className="text-[11px] text-[var(--color-text-muted)]">
                  Có tọa độ: {geocodedRestaurants.length}/{restaurants.length}
                </span>
              </div>

              <div className="max-h-[380px] overflow-y-auto space-y-2 pr-1 no-scrollbar">
                {nearbyEntries.length > 0 ? (
                  nearbyEntries.map((entry) => {
                    const isSelected = entry.restaurant.id === activeEntry?.restaurant.id;
                    const catMeta = getCategoryMeta(entry.restaurant.category);
                    return (
                      <div
                        key={entry.restaurant.id}
                        onClick={() => {
                          soundManager.playClick();
                          setSelectedId(entry.restaurant.id);
                        }}
                        className={`p-3 rounded-[14px] border flex items-center justify-between gap-3 cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-[var(--color-primary-light)]/40 border-[var(--color-primary)] shadow-xs'
                            : 'bg-[var(--color-surface-subtle)] border-[var(--color-border)] hover:border-[var(--color-primary)]/60'
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-[8px] bg-[var(--color-surface)] border border-[var(--color-border)] text-[11px] font-black text-[var(--color-primary)] shrink-0">
                              {formatDistance(entry.distanceKm)}
                            </span>
                            <h4 className="font-bold text-xs sm:text-sm text-[var(--color-text-primary)] truncate">
                              {entry.restaurant.name}
                            </h4>
                            {entry.restaurant.isFavorite && (
                              <Heart className="w-3.5 h-3.5 text-rose-500 fill-current shrink-0" />
                            )}
                          </div>

                          <p className="text-[11px] text-[var(--color-text-secondary)] truncate flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-stone-400 shrink-0" />
                            <span>{entry.restaurant.address || 'Chưa có địa chỉ'}</span>
                          </p>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[8px] text-[10px] font-bold border ${catMeta.badgeClass}`}
                            >
                              <Tag className="w-2.5 h-2.5" />
                              {catMeta.label}
                            </span>
                            {entry.restaurant.eaten ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="w-3 h-3" />
                                Đã ăn
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-orange-500">
                                <CircleDot className="w-3 h-3" />
                                Chưa thử
                              </span>
                            )}
                          </div>
                        </div>

                        <a
                          href={getRestaurantMapsUrl(entry.restaurant)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          title="Mở chỉ đường Google Maps"
                          className="w-9 h-9 rounded-[10px] bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[var(--color-primary)] text-[var(--color-primary)] flex items-center justify-center shrink-0"
                        >
                          <Navigation className="w-4 h-4" />
                        </a>
                      </div>
                    );
                  })
                ) : (
                  <div className="p-8 rounded-[14px] bg-[var(--color-surface-subtle)] border border-[var(--color-border)] text-center text-xs text-[var(--color-text-muted)]">
                    {!anchorPoint
                      ? 'Chọn "Vị trí của tôi (GPS)" hoặc dán link Google Maps làm tâm để xem danh sách quán gần đây.'
                      : `Chưa có quán nào trong bán kính ${radiusKm} km khớp bộ lọc hiện tại.`}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 sm:px-6 border-t border-[var(--color-border)] bg-[var(--color-surface-subtle)] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundManager.playClick();
                onClose();
              }}
              className="px-4 py-2.5 rounded-[12px] border border-[var(--color-border)] text-xs font-bold text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)] whitespace-nowrap"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={() => triggerScanAnimation()}
              disabled={!anchorPoint}
              className="px-3.5 py-2.5 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-bold text-[var(--color-text-primary)] hover:border-[var(--color-primary)] flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-40"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
              <span>Quét lại</span>
            </button>
          </div>

          <button
            type="button"
            disabled={nearbyEntries.length === 0}
            onClick={handlePickRandomNearby}
            className="btn-primary !rounded-[12px] px-5 py-2.5 text-xs sm:text-sm font-black flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
          >
            <Dices className="w-4 h-4" />
            <span>Quay chọn ngẫu nhiên gần đây ({nearbyEntries.length} quán)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
