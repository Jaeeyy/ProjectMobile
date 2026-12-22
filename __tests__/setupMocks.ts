import React from 'react';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const createHostComponent = (name: string) => {
  const Component = React.forwardRef(
    (
      props: Record<string, unknown> & { children?: React.ReactNode },
      ref: React.ForwardedRef<unknown>
    ) => React.createElement(name, { ...props, ref }, props.children)
  );
  Component.displayName = name;
  return Component;
};

const FlatListMock = React.forwardRef(
  (
    props: {
      data?: unknown[];
      renderItem?: (info: { item: unknown; index: number }) => React.ReactNode;
      keyExtractor?: (item: unknown, index: number) => string;
      ListEmptyComponent?: React.ReactNode | React.ComponentType;
      children?: React.ReactNode;
    },
    ref: React.ForwardedRef<unknown>
  ) => {
    const items = Array.isArray(props.data) ? props.data : [];
    const content =
      items.length === 0
        ? React.isValidElement(props.ListEmptyComponent)
          ? props.ListEmptyComponent
          : typeof props.ListEmptyComponent === 'function'
          ? React.createElement(props.ListEmptyComponent)
          : null
        : items.map((item, index) => {
            const key = props.keyExtractor
              ? props.keyExtractor(item, index)
              : String(index);
            return React.createElement(
              React.Fragment,
              { key },
              props.renderItem ? props.renderItem({ item, index }) : null
            );
          });
    return React.createElement('FlatList', { ref }, content);
  }
);
FlatListMock.displayName = 'FlatList';

const ModalMock = (props: {
  visible?: boolean;
  children?: React.ReactNode;
  onRequestClose?: () => void;
}) => {
  if (!props.visible) return null;
  return React.createElement(
    'Modal',
    { visible: true, onRequestClose: props.onRequestClose },
    props.children
  );
};

jest.mock('react-native', () => ({
  Platform: {
    OS: 'web',
    select: (obj: Record<string, unknown>) => obj.web ?? obj.default,
  },
  AppState: {
    currentState: 'active',
    isAvailable: true,
    addEventListener: jest.fn(() => ({
      remove: jest.fn(),
    })),
  },
  StyleSheet: {
    create: <T extends Record<string, unknown>>(styles: T): T => styles,
    flatten: (style: unknown) => style,
  },
  Alert: {
    alert: jest.fn(),
  },
  Linking: {
    openSettings: jest.fn(async () => undefined),
  },
  useWindowDimensions: jest.fn(() => ({
    width: 390,
    height: 844,
    scale: 2,
    fontScale: 1,
  })),
  View: createHostComponent('View'),
  Text: createHostComponent('Text'),
  Pressable: createHostComponent('Pressable'),
  TextInput: createHostComponent('TextInput'),
  ScrollView: createHostComponent('ScrollView'),
  FlatList: FlatListMock,
  Modal: ModalMock,
  Image: createHostComponent('Image'),
  ActivityIndicator: createHostComponent('ActivityIndicator'),
  KeyboardAvoidingView: createHostComponent('KeyboardAvoidingView'),
}));

jest.mock('react-native-reanimated', () => {
  const AnimatedView = createHostComponent('AnimatedView');
  return {
    __esModule: true,
    default: {
      View: AnimatedView,
    },
    cancelAnimation: jest.fn(),
    useSharedValue: (initial: number) => {
      let current = initial;
      return {
        get value() {
          return current;
        },
        set value(next: number) {
          current = next;
        },
        get: () => current,
        set: (next: number) => {
          current = next;
        },
      };
    },
    useAnimatedStyle: (updater: () => Record<string, unknown>) => updater(),
    withSpring: (toValue: number) => toValue,
    withTiming: (toValue: number) => toValue,
    withRepeat: (animation: number) => animation,
  };
});

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children?: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock('@expo/vector-icons', () => ({
  Ionicons: createHostComponent('Ionicons'),
}));

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
  },
  useLocalSearchParams: jest.fn(() => ({})),
}));

jest.mock('expo-location', () => ({
  Accuracy: {
    Balanced: 3,
    High: 4,
  },
  PermissionStatus: {
    UNDETERMINED: 'undetermined',
    GRANTED: 'granted',
    DENIED: 'denied',
  },
  requestForegroundPermissionsAsync: jest.fn(async () => ({
    granted: true,
    canAskAgain: true,
    status: 'granted',
  })),
  getForegroundPermissionsAsync: jest.fn(async () => ({
    granted: true,
    canAskAgain: true,
    status: 'granted',
  })),
  hasServicesEnabledAsync: jest.fn(async () => true),
  getCurrentPositionAsync: jest.fn(async () => ({
    coords: {
      latitude: -7.9666,
      longitude: 112.6326,
      accuracy: 10,
      speed: 0,
    },
    timestamp: Date.now(),
  })),
  getLastKnownPositionAsync: jest.fn(async () => null),
  watchPositionAsync: jest.fn(async () => ({
    remove: jest.fn(),
  })),
}));

jest.mock('react-native-maps', () => ({
  __esModule: true,
  default: createHostComponent('MapView'),
  Marker: createHostComponent('Marker'),
  Circle: createHostComponent('Circle'),
}));

jest.mock('react-native-view-shot', () => ({
  __esModule: true,
  default: createHostComponent('ViewShot'),
}));

jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
  isAvailableAsync: jest.fn(async () => false),
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-image-picker', () => ({
  PermissionStatus: {
    UNDETERMINED: 'undetermined',
    GRANTED: 'granted',
    DENIED: 'denied',
  },
  getCameraPermissionsAsync: jest.fn(async () => ({
    granted: true,
    canAskAgain: true,
    status: 'granted',
  })),
  requestCameraPermissionsAsync: jest.fn(async () => ({
    granted: true,
    canAskAgain: true,
    status: 'granted',
  })),
  getMediaLibraryPermissionsAsync: jest.fn(async () => ({
    granted: true,
    canAskAgain: true,
    status: 'granted',
  })),
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({
    granted: true,
    canAskAgain: true,
    status: 'granted',
  })),
  launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: null })),
  launchImageLibraryAsync: jest.fn(async () => ({
    canceled: true,
    assets: null,
  })),
}));

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    addEventListener: jest.fn(() => jest.fn()),
    fetch: jest.fn(async () => ({
      isConnected: true,
      isInternetReachable: true,
    })),
  },
}));
