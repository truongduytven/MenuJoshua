'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Restaurant, ThemePreset } from '@/types/restaurant';
import {
  getStoredRestaurants,
  saveStoredRestaurants,
  getStoredTheme,
  saveStoredTheme,
  getStoredSoundEnabled,
  saveStoredSoundEnabled,
} from '@/lib/storage';
import { soundManager } from '@/lib/audio';
import { DEFAULT_PROVINCE_ID, getProvinceLabel } from '@/lib/provinces';
import { DEFAULT_CATEGORY_ID, getCategoryMeta } from '@/lib/categories';
import {
  fetchRestaurantsApi,
  uploadImageApi,
  classifyRestaurantApi,
  resolveGoogleMapsApi,
  saveRestaurantApi,
  updateRestaurantApi,
  deleteRestaurantApi,
  bulkUpdateRestaurantsApi,
  bulkDeleteRestaurantsApi,
  clearAllRestaurantsApi,
} from '@/lib/api';
import { ConfirmPrivateKeyModal } from '@/components/ConfirmPrivateKeyModal';
import { RoutePlannerModal } from '@/components/RoutePlannerModal';
import { NearbyRadarModal } from '@/components/NearbyRadarModal';
import { ToastProvider, useToast } from '@/components/ToastContext';
import { Navbar } from '@/components/Navbar';
import { HeroBanner } from '@/components/HeroBanner';
import { FilterBar, StatusFilter } from '@/components/FilterBar';
import { RestaurantCard } from '@/components/RestaurantCard';
import { RestaurantDetailModal } from '@/components/RestaurantDetailModal';
import { AddEditRestaurantModal } from '@/components/AddEditRestaurantModal';
import { ThemeCustomizerModal } from '@/components/ThemeCustomizerModal';
import { RestaurantPickerModal } from '@/components/picker/RestaurantPickerModal';
import { TournamentModal } from '@/components/picker/TournamentModal';
import { WinnerScreen } from '@/components/picker/WinnerScreen';
import { QuizletCardDeck } from '@/components/QuizletCardDeck';
import { DataManagerModal } from '@/components/DataManagerModal';
import { Plus, UtensilsCrossed, Dices } from 'lucide-react';

function MainApp() {
  const { showToast } = useToast();

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [currentTheme, setCurrentTheme] = useState<ThemePreset>('orange-food');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isLoaded, setIsLoaded] = useState(false);

  // View Mode: 'grid' or 'flashcard' (Quizlet style)
  const [viewMode, setViewMode] = useState<'grid' | 'flashcard'>('grid');

  // Filter & Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProvince, setSelectedProvince] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<StatusFilter>('all');

  // Modals state
  const [isAddEditOpen, setIsAddEditOpen] = useState(false);
  const [editingRestaurant, setEditingRestaurant] = useState<Restaurant | null>(null);

  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [viewingRestaurant, setViewingRestaurant] = useState<Restaurant | null>(null);

  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [pickerOnlyFavorites, setPickerOnlyFavorites] = useState(false);

  const [isWinnerOpen, setIsWinnerOpen] = useState(false);
  const [winningRestaurant, setWinningRestaurant] = useState<Restaurant | null>(null);

  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);
  const [isDataManagerOpen, setIsDataManagerOpen] = useState(false);
  const [isRoutePlannerOpen, setIsRoutePlannerOpen] = useState(false);
  const [isTournamentOpen, setIsTournamentOpen] = useState(false);
  const [isRadarOpen, setIsRadarOpen] = useState(false);
  const [winnerSource, setWinnerSource] = useState<'picker' | 'tournament'>('picker');
  const [pendingDeleteRestaurant, setPendingDeleteRestaurant] = useState<Restaurant | null>(null);

  // Initialize data from local storage & DB on mount
  useEffect(() => {
    const loadedRestaurants = getStoredRestaurants();
    const loadedTheme = getStoredTheme();
    const loadedSound = getStoredSoundEnabled();

    setRestaurants(loadedRestaurants);
    setCurrentTheme(loadedTheme);
    setSoundEnabled(loadedSound);
    soundManager.setMuted(!loadedSound);
    document.documentElement.setAttribute('data-theme', loadedTheme);
    setIsLoaded(true);

    // Fetch data from Neon PostgreSQL database
    fetchRestaurantsApi()
      .then((dbData) => {
        setRestaurants(dbData || []);
        saveStoredRestaurants(dbData || []);
      })
      .catch((err) => {
        console.warn('Could not sync from database, using cached local data:', err);
      });

    const handleDataUpdate = () => {
      setRestaurants(getStoredRestaurants());
    };

    window.addEventListener('restaurants_updated', handleDataUpdate);

    return () => {
      window.removeEventListener('restaurants_updated', handleDataUpdate);
    };
  }, []);

  // Sync helpers
  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundManager.setMuted(!next);
    saveStoredSoundEnabled(next);
  };

  const handleSelectTheme = (theme: ThemePreset) => {
    setCurrentTheme(theme);
    saveStoredTheme(theme);
  };

  // Bulk update restaurants handler (for JSON import / reset)
  const handleUpdateAllRestaurants = async (
    newList: Restaurant[],
    options?: { mode?: 'replace' | 'append'; privateKey?: string }
  ) => {
    const mode = options?.mode || 'replace';
    const savedList = await bulkUpdateRestaurantsApi(newList, mode, options?.privateKey);
    setRestaurants(savedList);
    saveStoredRestaurants(savedList);
  };

  // Bulk delete selected restaurants (requires PRIVATE_KEY)
  const handleBulkDeleteRestaurants = async (ids: string[], privateKey: string) => {
    await bulkDeleteRestaurantsApi(ids, privateKey);
    const idSet = new Set(ids);
    const remaining = restaurants.filter((r) => !idSet.has(r.id));
    setRestaurants(remaining);
    saveStoredRestaurants(remaining);
  };

  // Clear all restaurants (requires PRIVATE_KEY)
  const handleClearAllRestaurants = async (privateKey: string) => {
    await clearAllRestaurantsApi(privateKey);
    setRestaurants([]);
    saveStoredRestaurants([]);
  };

  // Toggle favorite (Thả tim)
  const handleToggleFavorite = async (id: string) => {
    let nextFav = false;
    const updated = restaurants.map((r) => {
      if (r.id === id) {
        nextFav = !r.isFavorite;
        return {
          ...r,
          isFavorite: nextFav,
        };
      }
      return r;
    });

    setRestaurants(updated);
    saveStoredRestaurants(updated);

    const changedItem = updated.find((r) => r.id === id);
    if (changedItem) {
      if (viewingRestaurant?.id === id) {
        setViewingRestaurant(changedItem);
      }
      if (winningRestaurant?.id === id) {
        setWinningRestaurant(changedItem);
      }
    }

    try {
      await updateRestaurantApi(id, { isFavorite: nextFav });
    } catch (e) {
      console.error('Failed to update favorite in DB:', e);
    }
  };

  // Toggle eaten status directly
  const handleToggleEaten = async (id: string) => {
    let nextEaten = false;
    const updated = restaurants.map((r) => {
      if (r.id === id) {
        nextEaten = !r.eaten;
        return {
          ...r,
          eaten: nextEaten,
          eatenAt: nextEaten ? new Date().toISOString() : undefined,
        };
      }
      return r;
    });

    setRestaurants(updated);
    saveStoredRestaurants(updated);

    const changedItem = updated.find((r) => r.id === id);
    if (changedItem) {
      if (changedItem.eaten) {
        soundManager.playSuccessChime();
      }

      // Sync active modals if viewing this restaurant
      if (viewingRestaurant?.id === id) {
        setViewingRestaurant(changedItem);
      }
      if (winningRestaurant?.id === id) {
        setWinningRestaurant(changedItem);
      }
    }

    try {
      await updateRestaurantApi(id, {
        eaten: nextEaten,
        eatenAt: nextEaten ? new Date().toISOString() : undefined,
      });
    } catch (e) {
      console.error('Failed to update eaten status in DB:', e);
    }
  };

  // Save new or updated restaurant
  const handleSaveRestaurant = async (item: Restaurant, imageFile?: File | null) => {
    const existingItem = restaurants.find((r) => r.id === item.id);
    const exists = Boolean(existingItem);

    try {
      let itemToSave = item;
      if (
        itemToSave.mapUrl &&
        (!itemToSave.address || itemToSave.latitude == null || itemToSave.longitude == null)
      ) {
        try {
          const resolved = await resolveGoogleMapsApi(itemToSave.mapUrl);
          itemToSave = {
            ...itemToSave,
            mapUrl: resolved.mapUrl || itemToSave.mapUrl,
            address: itemToSave.address || resolved.address || '',
            latitude: itemToSave.latitude ?? resolved.latitude,
            longitude: itemToSave.longitude ?? resolved.longitude,
            province: itemToSave.province || resolved.province,
          };
        } catch (err) {
          console.warn('Could not auto-resolve map link before save:', err);
        }
      }

      if (imageFile) {
        const uploadedUrl = await uploadImageApi(imageFile, item.id);
        itemToSave = { ...itemToSave, imageUrl: uploadedUrl };
      } else if (/^data:image\/[a-zA-Z0-9+.-]+;base64,/i.test(item.imageUrl)) {
        const uploadedUrl = await uploadImageApi(item.imageUrl, item.id);
        itemToSave = { ...itemToSave, imageUrl: uploadedUrl };
      }

      const shouldClassify =
        !exists ||
        !itemToSave.category ||
        existingItem?.name !== itemToSave.name ||
        (existingItem?.note || '') !== (itemToSave.note || '');

      if (shouldClassify) {
        const category = await classifyRestaurantApi({
          name: itemToSave.name,
          address: itemToSave.address,
          note: itemToSave.note,
        });
        itemToSave = { ...itemToSave, category };
      }

      const savedItem = await saveRestaurantApi(itemToSave);
      const updated = exists
        ? restaurants.map((r) => (r.id === savedItem.id ? savedItem : r))
        : [savedItem, ...restaurants];

      setRestaurants(updated);
      saveStoredRestaurants(updated);
      if (viewingRestaurant?.id === savedItem.id) {
        setViewingRestaurant(savedItem);
      }
      if (winningRestaurant?.id === savedItem.id) {
        setWinningRestaurant(savedItem);
      }
      setIsAddEditOpen(false);
      setEditingRestaurant(null);

      showToast({
        title: exists ? '✓ Đã cập nhật thông tin quán!' : '🎉 Đã thêm quán mới vào danh sách!',
        description: savedItem.name,
        type: 'success',
      });
    } catch (e: unknown) {
      console.error('Failed to save restaurant to DB:', e);
      const message = e instanceof Error ? e.message : 'Không thể tải ảnh hoặc lưu quán ăn';
      showToast({
        title: 'Lưu quán thất bại',
        description: message,
        type: 'error',
      });
      throw e;
    }
  };

  // Request single restaurant delete (opens PRIVATE_KEY confirmation modal)
  const handleDeleteRestaurant = (id: string) => {
    const target = restaurants.find((r) => r.id === id);
    if (!target) return;
    setPendingDeleteRestaurant(target);
  };

  const handleConfirmDeleteSingleRestaurant = async (privateKey: string) => {
    if (!pendingDeleteRestaurant) return;
    const deletedItem = pendingDeleteRestaurant;
    await deleteRestaurantApi(deletedItem.id, privateKey);

    const remaining = restaurants.filter((r) => r.id !== deletedItem.id);
    setRestaurants(remaining);
    saveStoredRestaurants(remaining);
    if (viewingRestaurant?.id === deletedItem.id) {
      setViewingRestaurant(null);
    }
    if (winningRestaurant?.id === deletedItem.id) {
      setWinningRestaurant(null);
    }

    showToast({
      title: `✓ Đã xóa quán "${deletedItem.name}"`,
      type: 'info',
    });
  };

  const provinceCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of restaurants) {
      const provId = r.province || DEFAULT_PROVINCE_ID;
      counts[provId] = (counts[provId] || 0) + 1;
    }
    return counts;
  }, [restaurants]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of restaurants) {
      const catId = r.category || DEFAULT_CATEGORY_ID;
      counts[catId] = (counts[catId] || 0) + 1;
    }
    return counts;
  }, [restaurants]);

  // Filter & Sort Logic (Newest first by default, filtered by province, category, status & search query)
  const filteredRestaurants = useMemo(() => {
    let result = [...restaurants];

    if (selectedProvince !== 'all') {
      result = result.filter((r) => (r.province || DEFAULT_PROVINCE_ID) === selectedProvince);
    }

    if (selectedCategory !== 'all') {
      result = result.filter((r) => (r.category || DEFAULT_CATEGORY_ID) === selectedCategory);
    }

    if (selectedStatus === 'eaten') {
      result = result.filter((r) => r.eaten);
    } else if (selectedStatus === 'uneaten') {
      result = result.filter((r) => !r.eaten);
    } else if (selectedStatus === 'favorite') {
      result = result.filter((r) => r.isFavorite);
    }

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.address.toLowerCase().includes(q) ||
          getProvinceLabel(r.province).toLowerCase().includes(q) ||
          getCategoryMeta(r.category).label.toLowerCase().includes(q) ||
          (r.note && r.note.toLowerCase().includes(q))
      );
    }

    // Default sorting: newest first
    result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return result;
  }, [restaurants, searchQuery, selectedProvince, selectedCategory, selectedStatus]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedProvince('all');
    setSelectedCategory('all');
    setSelectedStatus('all');
  };

  // Statistics
  const eatenCount = useMemo(() => restaurants.filter((r) => r.eaten).length, [restaurants]);
  const uneatenCount = restaurants.length - eatenCount;
  const favoritedCount = useMemo(() => restaurants.filter((r) => r.isFavorite).length, [restaurants]);

  // Open Picker modal
  const handleOpenPicker = (onlyFavorites = false) => {
    if (restaurants.length === 0) {
      showToast({
        title: 'Chưa có quán nào trong danh sách!',
        description: 'Hãy bấm "+ Thêm quán" để bắt đầu nhé.',
        type: 'error',
      });
      return;
    }

    if (onlyFavorites && favoritedCount === 0) {
      showToast({
        title: 'Chưa có quán nào được thả tim ❤️',
        description: 'Chạm đúp vào ảnh quán hoặc bấm icon trái tim để yêu thích trước nhé!',
        type: 'warning',
      });
      return;
    }

    setPickerOnlyFavorites(onlyFavorites);
    setIsPickerOpen(true);
  };

  // When a winner is selected from picker
  const handleSelectWinner = (winner: Restaurant) => {
    setIsPickerOpen(false);
    setWinnerSource('picker');
    setWinningRestaurant(winner);
    setIsWinnerOpen(true);
  };

  // When a champion is selected from 1v1 tournament
  const handleSelectTournamentChampion = (champion: Restaurant) => {
    setIsTournamentOpen(false);
    setWinnerSource('tournament');
    setWinningRestaurant(champion);
    setIsWinnerOpen(true);
  };

  // Direct pick from card/modal
  const handleSelectDirectly = (res: Restaurant) => {
    setWinnerSource('picker');
    setWinningRestaurant(res);
    setIsWinnerOpen(true);
  };

  if (!isLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--color-background)]">
        <div className="text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-orange-500 text-white flex items-center justify-center mx-auto animate-bounce-gentle">
            <UtensilsCrossed className="w-7 h-7" />
          </div>
          <p className="font-extrabold text-stone-700 text-base">Đang mở thực đơn ngon lành...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--color-background)] text-[var(--color-text-primary)] transition-colors pb-24 sm:pb-12">
      {/* Top Sticky Navigation */}
      <Navbar
        totalCount={restaurants.length}
        eatenCount={eatenCount}
        uneatenCount={uneatenCount}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
        onOpenAddModal={() => {
          setEditingRestaurant(null);
          setIsAddEditOpen(true);
        }}
        onOpenRoutePlanner={() => setIsRoutePlannerOpen(true)}
        onOpenThemeModal={() => setIsThemeModalOpen(true)}
        onOpenDataManagerModal={() => setIsDataManagerOpen(true)}
      />

      {/* Main Container */}
      <main className="max-w-6xl mx-auto w-full px-4 sm:px-6 pt-6 flex-1">
        {/* Central Playful Hero CTA Banner */}
        <HeroBanner
          onOpenPicker={() => handleOpenPicker(false)}
          onOpenTournament={() => setIsTournamentOpen(true)}
          onOpenRoutePlanner={() => setIsRoutePlannerOpen(true)}
          onOpenNearbyRadar={() => setIsRadarOpen(true)}
          onOpenAddModal={() => {
            setEditingRestaurant(null);
            setIsAddEditOpen(true);
          }}
          restaurantCount={restaurants.length}
        />

        {/* Section Heading & Stats Bar */}
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-[var(--color-text-primary)] flex items-center gap-2">
              <span>Danh sách quán ăn</span>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[var(--color-surface-subtle)] border border-[var(--color-border)] text-[var(--color-text-secondary)]">
                {filteredRestaurants.length} / {restaurants.length} quán
              </span>
            </h2>
            <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
              Khám phá và lưu lại những địa điểm ăn uống ngon nhất • Chạm đúp để thả tim ❤️
            </p>
          </div>

          <button
            onClick={() => {
              soundManager.playClick();
              setEditingRestaurant(null);
              setIsAddEditOpen(true);
            }}
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-bold text-[var(--color-primary)] hover:border-[var(--color-primary)] transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Thêm quán mới</span>
          </button>
        </div>

        {/* Filter & View Switcher Bar */}
        <FilterBar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          selectedProvince={selectedProvince}
          onProvinceChange={setSelectedProvince}
          provinceCounts={provinceCounts}
          selectedCategory={selectedCategory}
          onCategoryChange={setSelectedCategory}
          categoryCounts={categoryCounts}
          selectedStatus={selectedStatus}
          onStatusChange={setSelectedStatus}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onResetFilters={handleResetFilters}
        />

        {/* Dynamic View: Quizlet Flashcard vs Grid */}
        {viewMode === 'flashcard' ? (
          <QuizletCardDeck
            restaurants={
              filteredRestaurants.length > 0 ||
              searchQuery.trim() ||
              selectedProvince !== 'all' ||
              selectedCategory !== 'all' ||
              selectedStatus !== 'all'
                ? filteredRestaurants
                : restaurants
            }
            onToggleFavorite={handleToggleFavorite}
            onToggleEaten={handleToggleEaten}
            onOpenPicker={handleOpenPicker}
            onSelectDirectly={handleSelectDirectly}
            onSwitchToGridView={() => setViewMode('grid')}
          />
        ) : filteredRestaurants.length > 0 ? (
          /* Restaurant Cards Grid */
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
            {filteredRestaurants.map((res) => (
              <RestaurantCard
                key={res.id}
                restaurant={res}
                onToggleEaten={handleToggleEaten}
                onToggleFavorite={handleToggleFavorite}
                onEdit={(item) => {
                  setEditingRestaurant(item);
                  setIsAddEditOpen(true);
                }}
                onDelete={handleDeleteRestaurant}
                onClick={(item) => {
                  setViewingRestaurant(item);
                  setIsDetailOpen(true);
                }}
                onSelectDirectly={handleSelectDirectly}
              />
            ))}
          </div>
        ) : (
          /* Empty State */
          <div className="py-16 px-6 text-center rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)] shadow-xs max-w-lg mx-auto my-8">
            <div className="w-20 h-20 rounded-3xl bg-[var(--color-primary-light)] text-[var(--color-primary)] flex items-center justify-center mx-auto mb-4 animate-bounce-gentle">
              <UtensilsCrossed className="w-10 h-10" />
            </div>

            {restaurants.length === 0 ? (
              <>
                <h3 className="text-xl font-black text-[var(--color-text-primary)]">
                  Chưa có quán nào cả!
                </h3>
                <p className="text-xs sm:text-sm text-[var(--color-text-secondary)] mt-1.5 max-w-sm mx-auto leading-relaxed">
                  Thêm những quán ăn bạn đang muốn thử hoặc các quán quen để bắt đầu quay chọn nhé!
                </p>
                <button
                  onClick={() => {
                    soundManager.playClick();
                    setEditingRestaurant(null);
                    setIsAddEditOpen(true);
                  }}
                  className="mt-6 btn-primary px-6 py-3 text-sm font-bold inline-flex items-center gap-2 shadow-md"
                >
                  <Plus className="w-4 h-4 stroke-[3]" />
                  <span>+ Thêm quán đầu tiên</span>
                </button>
              </>
            ) : (
              <>
                <h3 className="text-lg font-black text-[var(--color-text-primary)]">
                  Không tìm thấy quán nào phù hợp
                </h3>
                <p className="text-xs text-[var(--color-text-secondary)] mt-1 max-w-xs mx-auto">
                  Thử xóa bớt từ khóa tìm kiếm hoặc chọn lại bộ lọc nhé.
                </p>
                <button
                  onClick={handleResetFilters}
                  className="mt-4 px-4 py-2 rounded-xl bg-[var(--color-surface-subtle)] border border-[var(--color-border)] text-xs font-bold text-[var(--color-text-primary)] hover:bg-[var(--color-border-subtle)]"
                >
                  Đặt lại bộ lọc
                </button>
              </>
            )}
          </div>
        )}
      </main>

      {/* Modals */}
      {/* 1. Add / Edit Restaurant Modal */}
      <AddEditRestaurantModal
        isOpen={isAddEditOpen}
        initialData={editingRestaurant}
        onClose={() => {
          setIsAddEditOpen(false);
          setEditingRestaurant(null);
        }}
        onSave={handleSaveRestaurant}
      />

      {/* 2. Restaurant Detail Modal */}
      <RestaurantDetailModal
        restaurant={viewingRestaurant}
        isOpen={isDetailOpen}
        onClose={() => {
          setIsDetailOpen(false);
          setViewingRestaurant(null);
        }}
        onToggleEaten={handleToggleEaten}
        onToggleFavorite={handleToggleFavorite}
        onEdit={(item) => {
          setIsDetailOpen(false);
          setEditingRestaurant(item);
          setIsAddEditOpen(true);
        }}
        onDelete={(id) => {
          setIsDetailOpen(false);
          handleDeleteRestaurant(id);
        }}
        onSelectDirectly={handleSelectDirectly}
      />

      {/* 3. Picker Modal (Random mode with customizable candidate pool) */}
      <RestaurantPickerModal
        isOpen={isPickerOpen}
        initialOnlyFavorites={pickerOnlyFavorites}
        restaurants={restaurants}
        onClose={() => setIsPickerOpen(false)}
        onSelectWinner={handleSelectWinner}
      />

      {/* 4. Grand Winner Celebration Screen */}
      <WinnerScreen
        restaurant={winningRestaurant!}
        isOpen={isWinnerOpen && winningRestaurant !== null}
        playAgainLabel={winnerSource === 'tournament' ? 'Đấu lại giải mới' : 'Quay chọn lại'}
        onClose={() => {
          setIsWinnerOpen(false);
          setWinningRestaurant(null);
        }}
        onSpinAgain={() => {
          setIsWinnerOpen(false);
          if (winnerSource === 'tournament') {
            setIsTournamentOpen(true);
          } else {
            handleOpenPicker(false);
          }
        }}
        onToggleEaten={handleToggleEaten}
      />

      {/* 4b. 1v1 Knockout Tournament Modal */}
      <TournamentModal
        isOpen={isTournamentOpen}
        restaurants={restaurants}
        defaultProvince={selectedProvince}
        onClose={() => setIsTournamentOpen(false)}
        onSelectChampion={handleSelectTournamentChampion}
      />

      {/* 5. Theme & Settings Modal */}
      <ThemeCustomizerModal
        isOpen={isThemeModalOpen}
        currentTheme={currentTheme}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
        onSelectTheme={handleSelectTheme}
        onClose={() => setIsThemeModalOpen(false)}
        onResetSampleWithKey={async (sampleList, privateKey) => {
          await handleUpdateAllRestaurants(sampleList, { mode: 'replace', privateKey });
          setCurrentTheme(getStoredTheme());
          setSoundEnabled(getStoredSoundEnabled());
          showToast({
            title: '✓ Đã khôi phục dữ liệu mẫu 10 quán ban đầu!',
            type: 'success',
          });
        }}
        onImportReplaceWithKey={async (importedList, privateKey) => {
          await handleUpdateAllRestaurants(importedList, { mode: 'replace', privateKey });
          showToast({
            title: `✓ Đã nhập và thay thế ${importedList.length} quán ăn!`,
            type: 'success',
          });
        }}
      />

      {/* 6. Bulk Data & JSON Management Modal */}
      <DataManagerModal
        isOpen={isDataManagerOpen}
        restaurants={restaurants}
        onClose={() => setIsDataManagerOpen(false)}
        onUpdateRestaurants={handleUpdateAllRestaurants}
        onBulkDeleteRestaurants={handleBulkDeleteRestaurants}
        onClearAllRestaurants={handleClearAllRestaurants}
        onShowToast={showToast}
      />

      {/* 7. PRIVATE_KEY Confirmation Modal for single restaurant deletion */}
      <ConfirmPrivateKeyModal
        isOpen={pendingDeleteRestaurant !== null}
        title="Xác nhận xóa quán ăn"
        description={
          pendingDeleteRestaurant
            ? `Bạn chuẩn bị xóa quán "${pendingDeleteRestaurant.name}". Nhập đúng PRIVATE_KEY để xác nhận xóa khỏi hệ thống.`
            : ''
        }
        confirmLabel="Xác nhận xóa"
        onClose={() => setPendingDeleteRestaurant(null)}
        onConfirm={handleConfirmDeleteSingleRestaurant}
      />

      {/* 8. AI Route Planner Modal */}
      <RoutePlannerModal
        isOpen={isRoutePlannerOpen}
        restaurants={restaurants}
        defaultProvince={selectedProvince}
        onClose={() => setIsRoutePlannerOpen(false)}
        onViewRestaurant={(res) => {
          setViewingRestaurant(res);
          setIsDetailOpen(true);
        }}
        onToggleEaten={handleToggleEaten}
      />

      {/* 9. Nearby Radar Modal */}
      <NearbyRadarModal
        isOpen={isRadarOpen}
        restaurants={restaurants}
        onClose={() => setIsRadarOpen(false)}
        onViewRestaurant={(res) => {
          setViewingRestaurant(res);
          setIsDetailOpen(true);
        }}
        onPickRandomWinner={handleSelectDirectly}
      />
    </div>
  );
}

export default function HomePage() {
  return (
    <ToastProvider>
      <MainApp />
    </ToastProvider>
  );
}

