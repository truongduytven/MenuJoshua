export type Restaurant = {
  id: string;
  name: string;
  address: string;
  province?: string;
  category?: string;
  mapUrl?: string;
  latitude?: number;
  longitude?: number;
  imageUrl: string;
  eaten: boolean;
  eatenAt?: string;
  createdAt: string;
  note?: string;
  isFavorite?: boolean;
};


export type ThemePreset =
  | 'orange-food'
  | 'strawberry'
  | 'fresh-lime'
  | 'ocean-food'
  | 'grape-dessert'
  | 'dark-warm'
  | 'dark-midnight'
  | 'dark-matcha'
  | 'dark-neon'
  | 'dark-amoled';

export type ToastMessage = {
  id: string;
  title: string;
  description?: string;
  type?: 'success' | 'info' | 'warning' | 'error';
  action?: {
    label: string;
    onClick: () => void;
  };
};

export type RouteStyle = 'combo-day' | 'food-tour' | 'date-night' | 'smart-random';

export type RoutePreference = 'all' | 'uneaten' | 'favorite';

export type RouteSuggestRequest = {
  province: string;
  stopsCount: 2 | 3 | 4;
  style: RouteStyle;
  preference: RoutePreference;
  note?: string;
};

export type RouteStop = {
  stepOrder: number;
  restaurantId: string;
  roleLabel: string;
  suggestedTime: string;
  reason: string;
  travelTip?: string;
};

export type SuggestedRoute = {
  title: string;
  summary: string;
  relaxedFilterNote?: string;
  createdAt: string;
  request: RouteSuggestRequest;
  stops: RouteStop[];
};


