import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  Animated,
  PanResponder,
  StyleSheet,
  ScrollView,
  Dimensions,
  RefreshControl,
} from 'react-native';

import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Progress from '../assests/icons/progress.svg';
import Settings from '../assests/icons/settings.svg';
import Profile from '../assests/icons/profile.svg';
import NewChat from '../assests/icons/new_chat.svg';
import Filter from '../assests/icons/filter.svg';
import Images from '../assests/icons/images_icon.svg';
import AccountTab from '../components/Settings/AccountTab';
import History from '../assests/icons/history.svg';

const DRAWER_WIDTH = 280;
const EDGE_WIDTH = 24; // width of the invisible strip that catches the "open" swipe

// Estimated height of the 3-item chat context menu (Rename / Pin / Delete)
// plus vertical padding. Used to decide whether it should flip upward.
// Bump this if you add more menu items.
const CHAT_MENU_HEIGHT = 150;
// Extra clearance so the flipped-up menu doesn't collide with the
// account pill / bottom nav bar even on devices with a home indicator.
const SAFE_BOTTOM_BUFFER = 90;

// Buckets a chat's timestamp into a human date-group label.
// Falls back to "Older" if there's no timestamp at all.
function getDateGroup(timestamp) {
  if (!timestamp) return 'Older';

  const date = new Date(timestamp);
  if (isNaN(date.getTime())) return 'Older';

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(startOfToday);
  startOfYesterday.setDate(startOfYesterday.getDate() - 1);
  const startOfWeek = new Date(startOfToday);
  startOfWeek.setDate(startOfWeek.getDate() - 7);

  if (date >= startOfToday) return 'Today';
  if (date >= startOfYesterday) return 'Yesterday';
  if (date >= startOfWeek) return 'Previous 7 Days';
  return 'Older';
}

const DATE_GROUP_ORDER = ['Today', 'Yesterday', 'Previous 7 Days', 'Older'];

function groupChatsByDate(chatHistory) {
  const buckets = {};

  chatHistory.forEach(chat => {
    const group = getDateGroup(chat.timestamp);
    if (!buckets[group]) buckets[group] = [];
    buckets[group].push(chat);
  });

  return DATE_GROUP_ORDER.filter(group => buckets[group]?.length).map(group => ({
    label: group,
    chats: buckets[group],
  }));
}

// Splits chatHistory into { pinned, rest } so pinned chats can always get
// their own "Pinned" section at the top of Recents — same behavior
// ChatGPT/Claude use — regardless of whether the person has "Group by
// date" turned on or not. Only `rest` goes through date-grouping.
function splitPinned(chatHistory) {
  const pinned = chatHistory.filter(chat => chat.pinned);
  const rest = chatHistory.filter(chat => !chat.pinned);
  return { pinned, rest };
}

export default function Drawer({
  drawerOpen,
  openDrawer,
  closeDrawer,
  slideAnim,
  navigation,
  userName, // optional — pass a display name to show instead of "Sign in"
  onAccountPress, // optional — called when the bottom account pill is tapped; if omitted, navigates to AccountTab
  chatHistory = [], // [{ id, title, timestamp?, pinned? }, ...] — most recent first
  onChatPress, // optional — called with (chat) when a history item is tapped
  onRenameChat,
  onDeleteChat,
  onPinChat,
  refreshing = false, // optional — drives the pull-to-refresh spinner
  onRefresh, // optional — called when the user pulls down to refresh
}) {
  const insets = useSafeAreaInsets();
  const dragStart = useRef(-DRAWER_WIDTH);
  const [groupBy, setGroupBy] = useState('none'); // 'none' | 'date'
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [openMenuChatId, setOpenMenuChatId] = useState(null); // only one row's menu open at a time

  const overlayOpacity = slideAnim.interpolate({
    inputRange: [-DRAWER_WIDTH, 0],
    outputRange: [0, 0.5],
    extrapolate: 'clamp',
  });

  // --- Swipe from the left edge of the screen to OPEN ---
  const edgePanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: evt =>
        !drawerOpen && evt.nativeEvent.pageX < EDGE_WIDTH,
      onMoveShouldSetPanResponder: (evt, gestureState) =>
        !drawerOpen &&
        evt.nativeEvent.pageX < EDGE_WIDTH + 10 &&
        Math.abs(gestureState.dx) > 4,
      onPanResponderGrant: () => {
        dragStart.current = -DRAWER_WIDTH;
        slideAnim.setValue(-DRAWER_WIDTH);
      },
      onPanResponderMove: (evt, gestureState) => {
        const next = Math.min(
          0,
          Math.max(-DRAWER_WIDTH, dragStart.current + gestureState.dx),
        );
        slideAnim.setValue(next);
      },
      onPanResponderRelease: (evt, gestureState) => {
        const shouldOpen =
          gestureState.dx > DRAWER_WIDTH / 3 || gestureState.vx > 0.5;

        if (shouldOpen) {
          openDrawer();
        } else {
          Animated.timing(slideAnim, {
            toValue: -DRAWER_WIDTH,
            duration: 200,
            useNativeDriver: true,
          }).start();
        }
      },
    }),
  ).current;

  // --- Swipe left on the open panel to CLOSE ---
  const panelPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (evt, gestureState) =>
        drawerOpen &&
        gestureState.dx < -4 &&
        Math.abs(gestureState.dx) > Math.abs(gestureState.dy),
      onPanResponderGrant: () => {
        dragStart.current = 0;
      },
      onPanResponderMove: (evt, gestureState) => {
        const next = Math.min(
          0,
          Math.max(-DRAWER_WIDTH, dragStart.current + gestureState.dx),
        );
        slideAnim.setValue(next);
      },
      onPanResponderRelease: (evt, gestureState) => {
        const shouldClose =
          gestureState.dx < -DRAWER_WIDTH / 3 || gestureState.vx < -0.5;

        if (shouldClose) {
          closeDrawer();
        } else {
          Animated.timing(slideAnim, {
            toValue: 0,
            duration: 200,
            useNativeDriver: true,
          }).start();
        }
      },
    }),
  ).current;

  // Figure out the active route so we can highlight the matching menu item.
  // NOTE: assumes React Navigation. Adjust route names below to match your navigator.
  let currentRouteName = null;
  try {
    const state = navigation?.getState?.();
    currentRouteName = state?.routes?.[state.index]?.name;
  } catch (e) {
    currentRouteName = null;
  }

  const navigateTo = (routeName, params) => {
    closeDrawer();
    if (navigation && routeName) {
      navigation.navigate(routeName, params);
    }
  };

  const handleChatPress = chat => {
    closeDrawer();
    if (onChatPress) {
      onChatPress(chat);
      return;
    }
    if (navigation) {
      navigation.navigate('AIUserChatScreen', { chatId: chat.id });
    }
  };

  // Tapping the account pill: prefer a caller-supplied handler (e.g. to
  // open a custom modal), otherwise fall back to navigating straight to
  // the AccountTab screen — same navigateTo() pattern used everywhere else.
  const handleAccountPress = () => {
    closeDrawer();
    if (onAccountPress) {
      onAccountPress();
      return;
    }
    if (navigation) {
      navigation.navigate('AccountTab');
    }
  };

  const { pinned: pinnedChats, rest: unpinnedChats } = splitPinned(chatHistory);
  const groupedChats = groupBy === 'date' ? groupChatsByDate(unpinnedChats) : null;

  const renderHistoryItem = chat => (
    <HistoryItem
      key={chat.id}
      chat={chat}
      onPress={() => handleChatPress(chat)}
      onRename={onRenameChat}
      onDelete={onDeleteChat}
      onPin={onPinChat}
      menuVisible={openMenuChatId === chat.id}
      onToggleMenu={() =>
        setOpenMenuChatId(prev => (prev === chat.id ? null : chat.id))
      }
      onCloseMenu={() => setOpenMenuChatId(null)}
    />
  );

  return (
    <>
      {/* Invisible edge strip - always mounted (even while closed) so the open-swipe works */}
      {!drawerOpen && (
        <View {...edgePanResponder.panHandlers} style={styles.edgeCatcher} />
      )}

      {/* Dimming overlay - only present while open, tap to close */}
      {drawerOpen && (
        <Pressable onPress={closeDrawer} style={StyleSheet.absoluteFill}>
          <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]} />
        </Pressable>
      )}

      <Animated.View
        {...panelPanResponder.panHandlers}
        pointerEvents={drawerOpen ? 'auto' : 'none'}
        style={[styles.panel, { transform: [{ translateX: slideAnim }] }]}
      >
        {/* HEADER */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>CognifyAI 🧠</Text>

          <Pressable onPress={closeDrawer} hitSlop={10} style={styles.collapseButton}>
            <MaterialIcons name="keyboard-double-arrow-left" size={20} color="#94A3B8" />
          </Pressable>
        </View>

        {/* SCROLLABLE CONTENT — menu items + chat history. The account pill
            below is now a normal flex sibling (NOT absolutely positioned),
            so this ScrollView is automatically sized to the remaining space
            above it — there's no padding number to keep in sync with the
            pill's height anymore, and nothing can ever render behind it. */}
        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          onScrollBeginDrag={() => {
            setFilterMenuOpen(false);
            setOpenMenuChatId(null);
          }}
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor="#94A3B8" // iOS spinner color — matches muted text
                colors={['#6366F1']} // Android spinner color — matches accent
                progressBackgroundColor="#1E222B" // Android spinner pill bg
              />
            ) : undefined
          }
        >
          {/* MENU ITEMS */}
          <View style={styles.menuList}>
            <MenuItem
              icon={<NewChat width={19} height={19} />}
              title="New Chat"
              active={currentRouteName === 'NewChat'}
              onPress={() => navigateTo('AIUserChatScreen', { newChatKey: Date.now() })}
            />

            {/* Generate Image — routes into AIUserChatScreen the same way
                New Chat does (a fresh param value on every tap), and the
                screen's own useEffect watches `openImageModal` to pop the
                image-prompt dialog open once it lands there. This mirrors
                the newChatKey pattern already used above, rather than
                needing Drawer to reach into AIUserChatScreen's state
                directly. */}
            <MenuItem
              icon={<Images width={19} height={19} />}
              title="Generate Image"
              active={currentRouteName === 'GenerateImage'}
              onPress={() =>
                navigateTo('AIUserChatScreen', { openImageModal: Date.now() })
              }
            />

            <MenuItem
              icon={<Progress width={19} height={19} />}
              title="Progress"
              active={currentRouteName === 'Progress'}
              onPress={() => navigateTo('Progress')}
            />



            <MenuItem
                icon={<History width={19} height={19} />}
                title="History"
                active={currentRouteName === 'History'}
                onPress={() => navigateTo('HistoryScreen')}
            />

            <MenuItem
              icon={<Settings width={19} height={19} />}
              title="Settings"
              active={currentRouteName === 'Settings'}
              onPress={() => navigateTo('Settings')}
            />
          </View>

          {/* PINNED — always its own section at the very top of Recents,
              regardless of the Group-by-date toggle, matching ChatGPT/Claude. */}
          {pinnedChats.length > 0 && (
            <View style={styles.pinnedSection}>
              <Text style={styles.pinnedLabel}>Pinned</Text>
              {pinnedChats.map(renderHistoryItem)}
            </View>
          )}

          {/* RECENTS — chat history, always shown below the menu no matter what */}
          <View style={styles.recentsSection}>
            <View style={styles.recentsHeaderRow}>
              <Text style={styles.recentsLabel}>Recents</Text>

              <View>
                <Pressable
                  onPress={() => setFilterMenuOpen(prev => !prev)}
                  hitSlop={8}
                  style={[
                    styles.filterButton,
                    filterMenuOpen && styles.filterButtonActive,
                  ]}
                >
                  <Filter width={16} height={16} />
                </Pressable>

                {filterMenuOpen && (
                  <View style={styles.filterMenu}>
                    <Text style={styles.filterMenuLabel}>Group by</Text>

                    <FilterOption
                      label="None"
                      selected={groupBy === 'none'}
                      onPress={() => {
                        setGroupBy('none');
                        setFilterMenuOpen(false);
                      }}
                    />

                    <FilterOption
                      label="Date"
                      selected={groupBy === 'date'}
                      onPress={() => {
                        setGroupBy('date');
                        setFilterMenuOpen(false);
                      }}
                    />
                  </View>
                )}
              </View>
            </View>

            {unpinnedChats.length === 0 ? (
              <Text style={styles.recentsEmpty}>
                {chatHistory.length === 0 ? 'No chats yet' : 'No other chats'}
              </Text>
            ) : groupBy === 'date' ? (
              groupedChats.map(section => (
                <View key={section.label} style={styles.dateGroup}>
                  <Text style={styles.dateGroupLabel}>{section.label}</Text>
                  {section.chats.map(renderHistoryItem)}
                </View>
              ))
            ) : (
              unpinnedChats.map(renderHistoryItem)
            )}
          </View>
        </ScrollView>

        {/* ACCOUNT / SIGN IN PILL — a normal flex sibling below the
            ScrollView, NOT absolutely positioned. This guarantees the
            ScrollView's content area and this pill can never overlap,
            regardless of how much Recents content there is or how the
            pill's own height happens to render on a given device. */}
        <Pressable
          style={[
            styles.accountPill,
            { marginBottom: 12 + insets.bottom },
          ]}
          onPress={handleAccountPress}
        >
          <View style={styles.accountAvatar}>
            <Profile width={16} height={16} />
          </View>

          <Text style={styles.accountText}>{userName || 'Sign in'}</Text>

          <MaterialIcons name="expand-more" size={18} color="#64748B" />
        </Pressable>
      </Animated.View>
    </>
  );
}

function MenuItem({ icon, title, active, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.menuItem,
        active && styles.menuItemActive,
        pressed && !active && styles.menuItemPressed,
      ]}
    >
      <View style={styles.menuIconWrap}>{icon}</View>

      <Text style={[styles.menuText, active && styles.menuTextActive]}>
        {title}
      </Text>
    </Pressable>
  );
}

function HistoryItem({
  chat,
  onPress,
  onRename,
  onDelete,
  onPin,
  menuVisible,
  onToggleMenu,
  onCloseMenu,
}) {
  // Ref on the "..." button so we can measure its position on screen right
  // before opening the menu, to decide whether it should drop down or flip
  // upward. Without this, rows near the bottom of the list render their
  // menu partially/fully off-screen, hidden behind the account pill / nav bar.
  const insets = useSafeAreaInsets();
  const moreButtonRef = useRef(null);
  const [openUpward, setOpenUpward] = useState(false);

  const handleToggleMenu = () => {
    // Closing doesn't need a re-measure.
    if (menuVisible) {
      onToggleMenu();
      return;
    }

    moreButtonRef.current?.measureInWindow((x, y, width, height) => {
      const screenHeight = Dimensions.get('window').height;
      // SAFE_BOTTOM_BUFFER covers the account pill's own height/margins;
      // insets.bottom adds whatever the device's own nav bar/gesture area
      // takes up (3-button nav, gesture pill, iOS home indicator — varies
      // by phone), so this adapts instead of assuming one fixed device.
      const spaceBelow = screenHeight - (y + height) - SAFE_BOTTOM_BUFFER - insets.bottom;
      setOpenUpward(spaceBelow < CHAT_MENU_HEIGHT);
      onToggleMenu();
    });
  };

  return (
    <View style={styles.historyRow}>
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          styles.historyItem,
          pressed && styles.historyItemPressed,
        ]}
      >
        <View style={styles.historyItemTextRow}>
          {!!chat.pinned && (
            <MaterialIcons
              name="push-pin"
              size={12}
              color="#6366F1"
              style={styles.pinIcon}
            />
          )}

          <Text
            numberOfLines={1}
            style={styles.historyItemText}
          >
            {chat.title || 'Untitled chat'}
          </Text>
        </View>
      </Pressable>

      <View style={styles.moreButtonWrap}>
        <Pressable
          ref={moreButtonRef}
          hitSlop={10}
          style={styles.moreButton}
          onPress={handleToggleMenu}
        >
          <MaterialIcons
            name="more-horiz"
            size={22}
            color="#94A3B8"
          />
        </Pressable>

        {menuVisible && (
          <View
            style={[
              styles.chatMenu,
              openUpward ? styles.chatMenuUp : styles.chatMenuDown,
            ]}
          >
            <Pressable
              style={styles.chatMenuItem}
              onPress={() => {
                onCloseMenu();
                onRename?.(chat);
              }}
            >
              <MaterialIcons
                name="drive-file-rename-outline"
                size={18}
                color="#CBD5E1"
              />

              <Text style={styles.chatMenuText}>
                Rename
              </Text>
            </Pressable>

            <Pressable
              style={styles.chatMenuItem}
              onPress={() => {
                onCloseMenu();
                onPin?.(chat);
              }}
            >
              <MaterialIcons
                name="push-pin"
                size={18}
                color="#CBD5E1"
              />

              <Text style={styles.chatMenuText}>
                {chat.pinned ? 'Unpin chat' : 'Pin chat'}
              </Text>
            </Pressable>

            <Pressable
              style={styles.chatMenuItem}
              onPress={() => {
                onCloseMenu();
                onDelete?.(chat);
              }}
            >
              <MaterialIcons
                name="delete-outline"
                size={18}
                color="#EF4444"
              />

              <Text
                style={[
                  styles.chatMenuText,
                  { color: '#EF4444' },
                ]}
              >
                Delete
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}

function FilterOption({ label, selected, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.filterOption,
        pressed && styles.filterOptionPressed,
      ]}
    >
      <Text style={styles.filterOptionText}>{label}</Text>
      {selected && <MaterialIcons name="check" size={16} color="#6366F1" />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  edgeCatcher: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: EDGE_WIDTH,
    zIndex: 99,
  },

  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#000',
  },

  panel: {
    position: 'absolute',
    top: 0,
    left: 0,
    bottom: 0,
    width: DRAWER_WIDTH,
    backgroundColor: '#15181F',
    zIndex: 101,
    shadowColor: '#000',
    shadowOffset: { width: 4, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 14,
    elevation: 16,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 60,
    paddingHorizontal: 18,
    paddingBottom: 18,
  },

  headerTitle: {
    color: '#6366F1',
    fontSize: 19,
    fontWeight: '800',
  },

  collapseButton: {
    width: 30,
    height: 30,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // ScrollView now sits above the account pill as a normal flex sibling
  // (flex: 1 makes it consume exactly the space NOT taken by the pill),
  // so there's no fixed pixel padding to keep in sync with the pill's
  // real rendered height anymore.
  scrollArea: {
    flex: 1,
  },

  scrollContent: {
    paddingBottom: 12,
  },

  menuList: {
    paddingHorizontal: 10,
    marginTop: 4,
  },

  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 12,
    marginBottom: 2,
  },

  menuItemActive: {
    backgroundColor: '#232733',
  },

  menuItemPressed: {
    backgroundColor: 'rgba(255,255,255,0.04)',
  },

  menuIconWrap: {
    width: 24,
    alignItems: 'center',
  },

  menuText: {
    color: '#94A3B8',
    marginLeft: 12,
    fontSize: 14.5,
    fontWeight: '500',
  },

  menuTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },

  // Pinned section — sits directly under the menu, above Recents. Same
  // horizontal rhythm as recentsSection so the two visually match.
  pinnedSection: {
    marginTop: 16,
    paddingHorizontal: 10,
  },

  pinnedLabel: {
    color: '#64748B',
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: 0.2,
    paddingHorizontal: 12,
    marginBottom: 6,
  },

  recentsSection: {
    marginTop: 20,
    paddingHorizontal: 10,
  },

  recentsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    marginBottom: 8,
  },

  recentsLabel: {
    color: '#64748B',
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },

  filterButton: {
    width: 26,
    height: 26,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },

  filterButtonActive: {
    backgroundColor: '#232733',
  },

  filterMenu: {
    position: 'absolute',
    top: 30,
    right: 0,
    backgroundColor: '#2A2F3A',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 4,
    minWidth: 130,
    zIndex: 200,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 12,
  },

  filterMenuLabel: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingBottom: 4,
  },

  filterOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
  },

  filterOptionPressed: {
    backgroundColor: 'rgba(255,255,255,0.06)',
  },

  filterOptionText: {
    color: '#E2E8F0',
    fontSize: 13.5,
    fontWeight: '600',
  },

  recentsEmpty: {
    color: '#475569',
    fontSize: 13,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },

  dateGroup: {
    marginBottom: 14,
  },

  dateGroupLabel: {
    color: '#475569',
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 12,
    marginBottom: 4,
  },

  // historyRow is a flex row containing [historyItem, moreButtonWrap].
  // historyItem has `flex: 1` so it always takes exactly the remaining
  // width, letting numberOfLines={1} truncate against a real bound —
  // matching ChatGPT's sidebar, where the "..." button is always pinned
  // at a fixed width regardless of title length.
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  historyItem: {
    flex: 1,
    minWidth: 0, // allows the row to actually shrink instead of overflowing
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    marginBottom: 2,
  },

  historyItemPressed: {
    backgroundColor: 'rgba(255,255,255,0.04)',
  },

  historyItemTextRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  pinIcon: {
    marginRight: 5,
  },

  historyItemText: {
    flexShrink: 1,
    color: '#CBD5E1',
    fontSize: 13.5,
    fontWeight: '500',
  },

  // No longer absolutely positioned — this is now a normal flex sibling
  // rendered directly below the ScrollView inside the panel, so it can
  // never overlap or be overlapped by list content.
  accountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E222B',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginHorizontal: 14,
    marginTop: 8,
    // marginBottom is applied inline (12 + insets.bottom) so it clears
    // the device's own nav bar / gesture area / home indicator.
  },

  accountAvatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#2A2F3A',
    justifyContent: 'center',
    alignItems: 'center',
  },

  accountText: {
    flex: 1,
    color: '#E2E8F0',
    marginLeft: 10,
    fontSize: 13.5,
    fontWeight: '600',
  },

  // Fixed-width wrapper so the dots button never gets squeezed or
  // reflowed — it's always exactly as wide as it needs to be, pinned to
  // the right edge of the row.
  moreButtonWrap: {
    flexShrink: 0,
  },

  moreButton: {
    width: 34,
    height: 34,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Base menu style — direction (up/down) is applied via chatMenuUp /
  // chatMenuDown depending on whether there's room below the button.
  chatMenu: {
    position: 'absolute',
    right: 0,
    width: 170,
    backgroundColor: '#262B36',
    borderRadius: 12,
    paddingVertical: 6,
    zIndex: 500,
    elevation: 10,
  },

  chatMenuDown: {
    top: 32,
  },

  chatMenuUp: {
    bottom: 32, // anchors above the "..." button instead of below it
  },

  chatMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },

  chatMenuText: {
    color: '#E2E8F0',
    fontSize: 14,
    marginLeft: 12,
  },
});