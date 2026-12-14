'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Restaurant } from '@/types/restaurant';
import {
  X,
  Trophy,
  Swords,
  MapPin,
  Tag,
  Heart,
  CheckCircle2,
  CircleDot,
  Undo2,
  Dices,
  Utensils,
  Filter,
  ChevronDown,
  ChevronUp,
  Search,
  CheckSquare,
  Square,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { soundManager } from '@/lib/audio';
import { DEFAULT_PROVINCE_ID, PROVINCES, getProvinceLabel } from '@/lib/provinces';
import { CATEGORIES, DEFAULT_CATEGORY_ID, getCategoryMeta } from '@/lib/categories';

interface TournamentModalProps {
  isOpen: boolean;
  restaurants: Restaurant[];
  defaultProvince?: string;
  onClose: () => void;
  onSelectChampion: (restaurant: Restaurant) => void;
}

type BracketSizeOption = 4 | 8 | 16 | 'all';
type StatusFilterOption = 'all' | 'uneaten' | 'favorite';

interface RoundSnapshot {
  roundNumber: number;
  roundLabel: string;
  matches: [Restaurant, Restaurant][];
  byes: Restaurant[];
  matchIndex: number;
  winners: Restaurant[];
}

function shuffleArray<T>(list: T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function largestPowerOfTwoAtMost(n: number): number {
  let p = 1;
  while (p * 2 <= n) {
    p *= 2;
  }
  return p;
}

function getRoundLabel(totalInRound: number, byesCount: number, roundNumber: number): string {
  if (byesCount > 0) {
    return `Vòng sơ loại (Miễn đấu ${byesCount} quán)`;
  }
  if (totalInRound === 2) return 'Chung kết';
  if (totalInRound === 4) return 'Bán kết';
  if (totalInRound === 8) return 'Tứ kết';
  if (totalInRound === 16) return 'Vòng 1/8';
  return `Vòng ${roundNumber} (${totalInRound} quán)`;
}

function buildRound(participants: Restaurant[], roundNumber: number): RoundSnapshot {
  const n = participants.length;
  const p = largestPowerOfTwoAtMost(n);

  // When n is an exact power of 2, everyone plays with 0 byes
  const matchesCount = n === p ? n / 2 : n - p;
  const fightingCount = matchesCount * 2;

  const fighters = participants.slice(0, fightingCount);
  const byes = participants.slice(fightingCount);

  const matches: [Restaurant, Restaurant][] = [];
  for (let i = 0; i < fighters.length; i += 2) {
    matches.push([fighters[i], fighters[i + 1]]);
  }

  return {
    roundNumber,
    roundLabel: getRoundLabel(n, byes.length, roundNumber),
    matches,
    byes,
    matchIndex: 0,
    winners: [],
  };
}

export function TournamentModal({
  isOpen,
  restaurants,
  defaultProvince,
  onClose,
  onSelectChampion,
}: TournamentModalProps) {
  // Setup state
  const [selectedProvince, setSelectedProvince] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<StatusFilterOption>('all');
  const [sizeOption, setSizeOption] = useState<BracketSizeOption>(8);
  const [showCustomList, setShowCustomList] = useState(false);
  const [searchCandidate, setSearchCandidate] = useState('');
  const [excludedIds, setExcludedIds] = useState<string[]>([]);

  // Tournament arena state
  const [phase, setPhase] = useState<'setup' | 'arena'>('setup');
  const [currentRound, setCurrentRound] = useState<RoundSnapshot | null>(null);
  const [history, setHistory] = useState<RoundSnapshot[]>([]);
  const [totalParticipants, setTotalParticipants] = useState(0);
  const [completedPicks, setCompletedPicks] = useState(0);

  // Reset setup when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setPhase('setup');
    setCurrentRound(null);
    setHistory([]);
    setShowCustomList(false);
    setSearchCandidate('');
    setExcludedIds([]);

    const initProv =
      defaultProvince &&
      defaultProvince !== 'all' &&
      restaurants.filter((r) => (r.province || DEFAULT_PROVINCE_ID) === defaultProvince).length >= 2
        ? defaultProvince
        : 'all';

    setSelectedProvince(initProv);
    setSelectedCategory('all');
    setSelectedStatus('all');
    setSizeOption(restaurants.length >= 8 ? 8 : 'all');
  }, [isOpen, defaultProvince, restaurants]);

  const provinceCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of restaurants) {
      const p = r.province || DEFAULT_PROVINCE_ID;
      counts[p] = (counts[p] || 0) + 1;
    }
    return counts;
  }, [restaurants]);

  const filteredPool = useMemo(() => {
    return restaurants.filter((r) => {
      if (selectedProvince !== 'all' && (r.province || DEFAULT_PROVINCE_ID) !== selectedProvince) {
        return false;
      }
      if (selectedCategory !== 'all' && (r.category || DEFAULT_CATEGORY_ID) !== selectedCategory) {
        return false;
      }
      if (selectedStatus === 'uneaten' && r.eaten) return false;
      if (selectedStatus === 'favorite' && !r.isFavorite) return false;
      return true;
    });
  }, [restaurants, selectedProvince, selectedCategory, selectedStatus]);

  const activePool = useMemo(() => {
    const excludedSet = new Set(excludedIds);
    return filteredPool.filter((r) => !excludedSet.has(r.id));
  }, [filteredPool, excludedIds]);

  const displayedCandidates = useMemo(() => {
    if (!searchCandidate.trim()) return filteredPool;
    const q = searchCandidate.toLowerCase();
    return filteredPool.filter(
      (r) => r.name.toLowerCase().includes(q) || r.address.toLowerCase().includes(q)
    );
  }, [filteredPool, searchCandidate]);

  if (!isOpen) return null;

  const effectiveCount =
    sizeOption === 'all' ? activePool.length : Math.min(sizeOption, activePool.length);

  const previewRound1 =
    effectiveCount >= 2
      ? (() => {
          const p = largestPowerOfTwoAtMost(effectiveCount);
          const firstMatches = effectiveCount === p ? effectiveCount / 2 : effectiveCount - p;
          const byes = effectiveCount - firstMatches * 2;
          return { firstMatches, byes, totalPicks: effectiveCount - 1 };
        })()
      : null;

  const handleToggleCandidate = (id: string) => {
    soundManager.playClick();
    setExcludedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const startTournament = () => {
    if (effectiveCount < 2) return;
    soundManager.playSuccessChime();
    const shuffled = shuffleArray(activePool).slice(0, effectiveCount);
    const round1 = buildRound(shuffled, 1);

    setTotalParticipants(shuffled.length);
    setCompletedPicks(0);
    setHistory([]);
    setCurrentRound(round1);
    setPhase('arena');
  };

  const handlePickWinner = (winner: Restaurant) => {
    if (!currentRound) return;

    // Save deep-enough snapshot for Undo
    setHistory((prev) => [
      ...prev,
      {
        ...currentRound,
        matches: [...currentRound.matches],
        byes: [...currentRound.byes],
        winners: [...currentRound.winners],
      },
    ]);

    const nextWinners = [...currentRound.winners, winner];
    const nextMatchIdx = currentRound.matchIndex + 1;
    setCompletedPicks((prev) => prev + 1);

    // Still more matches in current round
    if (nextMatchIdx < currentRound.matches.length) {
      soundManager.playClick();
      setCurrentRound({
        ...currentRound,
        matchIndex: nextMatchIdx,
        winners: nextWinners,
      });
      return;
    }

    // Current round finished -> combine round winners + round byes
    const advancing = [...nextWinners, ...currentRound.byes];
    if (advancing.length === 1) {
      // Champion crowned!
      onClose();
      onSelectChampion(advancing[0]);
      return;
    }

    soundManager.playSuccessChime();
    const nextRound = buildRound(shuffleArray(advancing), currentRound.roundNumber + 1);
    setCurrentRound(nextRound);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    soundManager.playClick();
    const lastSnapshot = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    setCurrentRound(lastSnapshot);
    setCompletedPicks((prev) => Math.max(0, prev - 1));
  };

  const handleRandomPair = () => {
    if (!currentRound) return;
    const match = currentRound.matches[currentRound.matchIndex];
    if (!match) return;
    const chosen = match[Math.floor(Math.random() * 2)];
    handlePickWinner(chosen);
  };

  const currentMatch = currentRound?.matches[currentRound.matchIndex];
  const totalPicksNeeded = Math.max(1, totalParticipants - 1);
  const progressPercent = Math.min(100, Math.round((completedPicks / totalPicksNeeded) * 100));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-pop-in overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-3xl bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[22px] shadow-2xl overflow-hidden my-4 max-h-[94vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-[var(--color-border)] flex items-center justify-between bg-[var(--color-surface-subtle)]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-[12px] bg-[var(--color-primary)] text-white flex items-center justify-center shadow-xs shrink-0">
              {phase === 'arena' ? <Swords className="w-4 h-4" /> : <Trophy className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black text-[var(--color-text-primary)] truncate">
                {phase === 'setup' ? 'Đấu Loại 1v1 Chọn Quán' : currentRound?.roundLabel}
              </h2>
              <p className="text-xs text-[var(--color-text-secondary)] truncate mt-0.5">
                {phase === 'setup'
                  ? 'Chọn từng cặp đối đầu trực tiếp đến khi tìm ra quán vô địch'
                  : `Trận ${(currentRound?.matchIndex || 0) + 1} / ${currentRound?.matches.length || 1} • Tiến độ ${completedPicks}/${totalPicksNeeded} lượt`}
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
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">
          {phase === 'setup' ? (
            <>
              {/* Bracket Size Selector */}
              <div>
                <label className="block text-xs font-bold text-[var(--color-text-primary)] mb-2">
                  Quy mô giải đấu
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {([
                    { id: 4 as const, label: '4 quán', sub: 'Bán kết → Chung kết' },
                    { id: 8 as const, label: '8 quán', sub: 'Tứ kết → Chung kết' },
                    { id: 16 as const, label: '16 quán', sub: 'Vòng 1/8 → Chung kết' },
                    { id: 'all' as const, label: `Tất cả (${activePool.length})`, sub: 'Đấu toàn bộ danh sách' },
                  ]).map((opt) => {
                    const disabled =
                      opt.id !== 'all' && activePool.length < opt.id;
                    const isSelected = sizeOption === opt.id;
                    return (
                      <button
                        key={String(opt.id)}
                        type="button"
                        disabled={disabled}
                        onClick={() => {
                          soundManager.playClick();
                          setSizeOption(opt.id);
                        }}
                        className={`px-3.5 py-3 rounded-[14px] border text-left transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                          isSelected
                            ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)] shadow-sm'
                            : 'bg-[var(--color-surface)] text-[var(--color-text-primary)] border-[var(--color-border)] hover:border-[var(--color-primary)]'
                        }`}
                      >
                        <div className="text-sm font-black leading-snug">{opt.label}</div>
                        <div
                          className={`text-[11px] mt-0.5 leading-snug ${
                            isSelected ? 'text-white/90' : 'text-[var(--color-text-muted)]'
                          }`}
                        >
                          {opt.sub}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Filters Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[var(--color-text-primary)] mb-1.5">
                    Tỉnh / Thành phố
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-[var(--color-primary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={selectedProvince}
                      onChange={(e) => {
                        setExcludedIds([]);
                        setSelectedProvince(e.target.value);
                      }}
                      className="w-full appearance-none pl-10 pr-9 py-2.5 rounded-[12px] bg-[var(--color-surface)] border border-[var(--color-border)] text-xs font-bold text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-primary)] cursor-pointer"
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
                    Phân loại quán
                  </label>
                  <div className="relative">
                    <Tag className="w-4 h-4 text-[var(--color-primary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={selectedCategory}
                      onChange={(e) => {
                        setExcludedIds([]);
                        setSelectedCategory(e.target.value);
                      }}
                      className="w-full appearance-none pl-10 pr-9 py-2.5 rounded-[12px] bg-[var(--color-surface)] border border-[var(--color-border)] text-xs font-bold text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-primary)] cursor-pointer"
                    >
                      <option value="all">Tất cả phân loại</option>
                      {CATEGORIES.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* Status Pills */}
              <div className="flex flex-wrap items-center gap-2">
                {([
                  { id: 'all' as const, label: 'Tất cả trạng thái' },
                  { id: 'uneaten' as const, label: 'Chỉ quán chưa thử' },
                  { id: 'favorite' as const, label: 'Chỉ quán yêu thích ❤️' },
                ]).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      soundManager.playClick();
                      setExcludedIds([]);
                      setSelectedStatus(st.id);
                    }}
                    className={`px-3.5 py-2 rounded-[10px] text-xs font-bold border transition-all cursor-pointer ${
                      selectedStatus === st.id
                        ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
                        : 'bg-[var(--color-surface)] text-[var(--color-text-secondary)] border-[var(--color-border)] hover:border-[var(--color-primary)]'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              {/* Collapsible Manual Selection Drawer */}
              <div className="rounded-[14px] bg-[var(--color-surface-subtle)] border border-[var(--color-border)] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowCustomList((prev) => !prev)}
                  className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                >
                  <div className="flex items-center gap-2">
                    <Filter className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                    <span>Tùy chỉnh danh sách ứng viên ({activePool.length}/{filteredPool.length})</span>
                  </div>
                  <div className="flex items-center gap-1 text-[11px] font-black text-[var(--color-primary)]">
                    <span>{showCustomList ? 'Thu gọn' : 'Chọn bớt'}</span>
                    {showCustomList ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </div>
                </button>

                {showCustomList && (
                  <div className="px-4 pb-3.5 pt-2.5 border-t border-[var(--color-border)] space-y-2.5">
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={searchCandidate}
                          onChange={(e) => setSearchCandidate(e.target.value)}
                          placeholder="Tìm nhanh quán..."
                          className="w-full pl-8 pr-3 py-2 rounded-[10px] bg-[var(--color-surface)] border border-[var(--color-border)] text-xs text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-primary)]"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setExcludedIds([])}
                        className="text-[11px] font-bold text-[var(--color-primary)] hover:underline whitespace-nowrap"
                      >
                        Chọn hết
                      </button>
                      <button
                        type="button"
                        onClick={() => setExcludedIds(filteredPool.map((r) => r.id))}
                        className="text-[11px] font-bold text-stone-400 hover:underline whitespace-nowrap"
                      >
                        Bỏ hết
                      </button>
                    </div>

                    <div className="max-h-36 overflow-y-auto space-y-1 pr-1 no-scrollbar">
                      {displayedCandidates.map((res) => {
                        const isIncluded = !excludedIds.includes(res.id);
                        return (
                          <div
                            key={res.id}
                            onClick={() => handleToggleCandidate(res.id)}
                            className={`p-2 rounded-[10px] border flex items-center justify-between cursor-pointer transition-all ${
                              isIncluded
                                ? 'bg-[var(--color-surface)] border-[var(--color-primary)]'
                                : 'bg-[var(--color-surface)]/40 border-transparent opacity-50'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {isIncluded ? (
                                <CheckSquare className="w-4 h-4 text-[var(--color-primary)] shrink-0" />
                              ) : (
                                <Square className="w-4 h-4 text-stone-400 shrink-0" />
                              )}
                              <span className="text-xs font-bold truncate text-[var(--color-text-primary)]">
                                {res.name}
                              </span>
                            </div>
                            {res.isFavorite && <span className="text-xs shrink-0">❤️</span>}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Bracket Structure Preview */}
              {previewRound1 ? (
                <div className="px-4 py-3 rounded-[14px] bg-[var(--color-primary-light)]/50 border border-[var(--color-primary)]/25 text-xs text-[var(--color-text-primary)] flex items-start gap-2.5">
                  <Sparkles className="w-4 h-4 text-[var(--color-primary)] shrink-0 mt-0.5" />
                  <div className="space-y-0.5 leading-relaxed">
                    <p className="font-black">
                      Sẵn sàng đấu {effectiveCount} quán ({previewRound1.totalPicks} lượt chọn)
                    </p>
                    <p className="text-[11px] text-[var(--color-text-secondary)]">
                      {previewRound1.byes > 0
                        ? `Vòng đầu có ${previewRound1.firstMatches} trận loại trực tiếp và ${previewRound1.byes} quán được miễn đấu vào thẳng vòng sau.`
                        : `Vòng đầu gồm ${previewRound1.firstMatches} trận đấu trực tiếp để tiến vào vòng tiếp theo.`}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="px-4 py-3 rounded-[14px] bg-amber-500/10 border border-amber-500/25 text-xs font-bold text-amber-700 dark:text-amber-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>Cần ít nhất 2 quán khớp điều kiện để bắt đầu đấu loại 1v1.</span>
                </div>
              )}
            </>
          ) : (
            /* ARENA VIEW */
            <div className="space-y-4">
              {/* Progress Bar */}
              <div className="space-y-1.5">
                <div className="w-full h-2 rounded-full bg-[var(--color-surface-subtle)] overflow-hidden border border-[var(--color-border)]">
                  <div
                    className="h-full bg-[var(--color-primary)] transition-all duration-300 rounded-full"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>

              {/* Byes Notification in Round 1 if any */}
              {currentRound && currentRound.byes.length > 0 && (
                <div className="px-3.5 py-2.5 rounded-[12px] bg-[var(--color-surface-subtle)] border border-[var(--color-border)] text-xs text-[var(--color-text-secondary)] leading-relaxed">
                  <span className="font-bold text-[var(--color-primary)]">Miễn đấu vòng này: </span>
                  <span>{currentRound.byes.map((b) => b.name).join(', ')}</span>
                </div>
              )}

              {/* 1v1 Matchup Cards */}
              {currentMatch && (
                <div className="relative grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4 items-stretch">
                  {currentMatch.map((candidate, sideIdx) => {
                    const catMeta = getCategoryMeta(candidate.category);
                    return (
                      <button
                        key={candidate.id}
                        type="button"
                        onClick={() => handlePickWinner(candidate)}
                        className="group relative flex flex-col text-left rounded-[16px] bg-[var(--color-surface-subtle)] border-2 border-[var(--color-border)] hover:border-[var(--color-primary)] overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl cursor-pointer"
                      >
                        {/* Image */}
                        <div className="relative w-full aspect-[16/10] sm:aspect-[4/3] bg-stone-900 overflow-hidden">
                          {candidate.imageUrl ? (
                            <img
                              src={candidate.imageUrl}
                              alt={candidate.name}
                              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center bg-[var(--color-surface)] text-stone-400">
                              <Utensils className="w-10 h-10 text-[var(--color-primary)] mb-1" />
                              <span className="text-xs font-bold">Chưa có ảnh</span>
                            </div>
                          )}

                          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />

                          {/* Top Corner Badges */}
                          <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                            <span className="px-2.5 py-0.5 rounded-full bg-black/60 backdrop-blur-md text-white text-[10px] font-black border border-white/15">
                              {sideIdx === 0 ? 'Lựa chọn A' : 'Lựa chọn B'}
                            </span>
                            {candidate.eaten ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-bold flex items-center gap-1">
                                <CheckCircle2 className="w-2.5 h-2.5" />
                                Đã ăn
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-black/60 text-amber-300 text-[10px] font-bold flex items-center gap-1">
                                <CircleDot className="w-2.5 h-2.5" />
                                Chưa thử
                              </span>
                            )}
                          </div>

                          {candidate.isFavorite && (
                            <div className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-rose-500 text-white flex items-center justify-center shadow-md">
                              <Heart className="w-3.5 h-3.5 fill-current" />
                            </div>
                          )}

                          {/* Bottom Choose Cue on hover */}
                          <div className="absolute bottom-2.5 right-2.5 px-3 py-1 rounded-[10px] bg-[var(--color-primary)] text-white text-[11px] font-black shadow-md opacity-90 group-hover:opacity-100 group-hover:scale-105 transition-all">
                            Chọn quán này →
                          </div>
                        </div>

                        {/* Info */}
                        <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                          <div>
                            <h3 className="font-black text-base text-[var(--color-text-primary)] group-hover:text-[var(--color-primary)] transition-colors line-clamp-1">
                              {candidate.name}
                            </h3>
                            <p className="text-xs text-[var(--color-text-secondary)] flex items-start gap-1 mt-1 line-clamp-1">
                              <MapPin className="w-3.5 h-3.5 text-stone-400 shrink-0 mt-0.5" />
                              <span>{candidate.address || 'Chưa cập nhật địa chỉ'}</span>
                            </p>

                            {/* Province & Category badges below address */}
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-[var(--color-primary-light)] text-[var(--color-primary)] border border-[var(--color-primary)]/15">
                                <MapPin className="w-2.5 h-2.5 shrink-0" />
                                {getProvinceLabel(candidate.province)}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${catMeta.badgeClass}`}
                              >
                                <Tag className="w-2.5 h-2.5 shrink-0" />
                                {catMeta.label}
                              </span>
                            </div>
                          </div>

                          {candidate.note && (
                            <p className="text-[11px] text-[var(--color-text-muted)] italic line-clamp-2 pt-1 border-t border-[var(--color-border)]">
                              &ldquo;{candidate.note}&rdquo;
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })}

                  {/* Center VS Badge */}
                  <div className="hidden md:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-[var(--color-primary)] text-white font-black text-sm items-center justify-center shadow-xl ring-4 ring-[var(--color-surface)] pointer-events-none z-10">
                    VS
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 sm:px-6 border-t border-[var(--color-border)] bg-[var(--color-surface-subtle)] flex flex-wrap items-center justify-between gap-2.5">
          {phase === 'setup' ? (
            <>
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
                disabled={effectiveCount < 2}
                onClick={startTournament}
                className="btn-primary !rounded-[12px] px-5 py-2.5 text-xs sm:text-sm font-black flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Swords className="w-4 h-4" />
                <span>Bắt đầu đấu loại ({effectiveCount} quán)</span>
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={history.length === 0}
                  onClick={handleUndo}
                  className="px-3.5 py-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-subtle)] text-xs font-bold text-[var(--color-text-primary)] flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Lùi 1 lượt</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundManager.playClick();
                    setPhase('setup');
                  }}
                  className="px-3.5 py-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-bold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] whitespace-nowrap"
                >
                  Đổi giải đấu
                </button>
              </div>

              <button
                type="button"
                onClick={handleRandomPair}
                className="px-4 py-2 rounded-[10px] bg-[var(--color-surface)] border border-[var(--color-primary)]/40 hover:border-[var(--color-primary)] text-xs font-black text-[var(--color-primary)] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Dices className="w-3.5 h-3.5" />
                <span>Chọn ngẫu nhiên cặp này</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
