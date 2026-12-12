import AsyncStorage from "@react-native-async-storage/async-storage";
import { Asset } from "expo-asset";
import { useRouter, type Href } from "expo-router";
import LottieView from "lottie-react-native";
import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Image,
  Linking,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from "react-native-svg";
import AppText from "../components/app-text";
import KidoAnimatedLogo from "../components/kido-animated-logo";
import PlayerAvatar from "../components/player-avatar";
import WelcomeSkeleton from "../components/welcome-skeleton";
import { getSubscriptionPlans, type SubscriptionPlan } from "../lib/api";
import { useKidoLanguage } from "../lib/language-context";
import { parseSelectedPlayer, type SelectedPlayer } from "../lib/selected-player";

// Visual Assets
const logoImage = require("../assets/logo.png");
const starIcon = require("../assets/star.png");
const lightningIcon = require("../assets/lightning.png");
const fireIcon = require("../assets/fire.png");
const crownIcon = require("../assets/crown.png");
const giftIcon = require("../assets/gift.png");
const drumIcon = require("../assets/drum.png");
const mapIcon = require("../assets/3d-map.png");
const gpsLocationIcon = require("../assets/gps-location.png");
const playStoreQrImage = require("../assets/kido-play-qr.png");
const GOOGLE_PLAY_URL = "https://play.google.com/store/apps/details?id=com.joshnicas.kido&pcampaignid=web_share";
const kilimanjaroImage = require("../assets/lands/kilimanjaro.png");
const mwanzaImage = require("../assets/lands/mwanza.png");

// User Provided Gameplay Screenshots
const homeAdventureScreenshot = require("../assets/screenshots/home-adventure.png");
const mwanzaLandScreenshot = require("../assets/screenshots/mwanza-land.png");
const kilimanjaroGameScreenshot = require("../assets/screenshots/kilimanjaro-game.png");

// Preload list for skeleton loader (split into stages using the real project assets)
const UPPER_ASSETS = [logoImage, starIcon, lightningIcon];
const MID_ASSETS = [fireIcon, crownIcon, giftIcon, drumIcon, mapIcon];
const LOWER_ASSETS = [
  kilimanjaroImage,
  mwanzaImage,
  homeAdventureScreenshot,
  mwanzaLandScreenshot,
  kilimanjaroGameScreenshot,
  playStoreQrImage,
];

const WELCOME_PRELOAD_ASSETS = [
  ...UPPER_ASSETS,
  ...MID_ASSETS,
  ...LOWER_ASSETS,
  require("../assets/players/profile.png"),
  require("../assets/players/profile2.png"),
  require("../assets/players/profile3.png"),
  require("../assets/players/profile4.png"),
];

const DEFAULT_PRICING_PLANS: SubscriptionPlan[] = [
  { id: "monthly", code: "month", name: "1 month", price: 1000, currency: "TSh", duration: 1, durationUnit: "MONTH" },
  { id: "half-year", code: "half-year", name: "6 months", price: 5000, currency: "TSh", duration: 6, durationUnit: "MONTH" },
  { id: "year", code: "year", name: "1 year", price: 10000, currency: "TSh", duration: 12, durationUnit: "MONTH" },
];

interface HeroBuddy {
  id: SelectedPlayer;
  name: string;
  titleEn: string;
  titleSw: string;
  roleEn: string;
  roleSw: string;
  badge: string;
  catchphraseEn: string;
  catchphraseSw: string;
  accentColor: string;
  lightBg: string;
  borderColor: string;
  badgeBg: string;
  powersEn: string[];
  powersSw: string[];
}

const HEROES: HeroBuddy[] = [
  {
    id: 1,
    name: "Kelvin",
    titleEn: "The Math & Puzzle Wizard",
    titleSw: "Mchawi wa Hisabati na Mafumbo",
    roleEn: "Quick Thinker",
    roleSw: "Mfikiri wa Haraka",
    badge: "🔢 Number Master",
    catchphraseEn: "“Numbers are secret clues waiting to be unlocked!”",
    catchphraseSw: "“Nambari ni vidokezo vya siri vinavyosubiri kutatuliwa!”",
    accentColor: "#0284C7",
    lightBg: "#F0F9FF",
    borderColor: "#38BDF8",
    badgeBg: "#E0F2FE",
    powersEn: ["Math Battles", "Logic Puzzles", "Sharp Memory"],
    powersSw: ["Hisabati ya Kichwa", "Mafumbo ya Akili", "Kumbukumbu Nzuri"],
  },
  {
    id: 2,
    name: "Musa",
    titleEn: "The Fearless Explorer",
    titleSw: "Mvumbuzi Jasiri wa Asili",
    roleEn: "Nature Scout",
    roleSw: "Mpelelezi wa Mazingira",
    badge: "🧭 Brave Navigator",
    catchphraseEn: "“Let’s climb Mount Kilimanjaro and uncover secrets!”",
    catchphraseSw: "“Tupande Mlima Kilimanjaro na kugundua siri za asili!”",
    accentColor: "#059669",
    lightBg: "#ECFDF5",
    borderColor: "#34D399",
    badgeBg: "#D1FAE5",
    powersEn: ["Science & Nature", "Trail Navigation", "Bold Courage"],
    powersSw: ["Sayansi na Wanyama", "Mwelekeo wa Njia", "Ujasiri Mkuu"],
  },
  {
    id: 3,
    name: "Neema",
    titleEn: "The Song & Story Superstar",
    titleSw: "Nyota wa Nyimbo na Hadithi",
    roleEn: "Creative Star",
    roleSw: "Nyota Mbunifu",
    badge: "🎵 Melody Champion",
    catchphraseEn: "“Singing and dancing make every lesson super fun!”",
    catchphraseSw: "“Kuimba na kucheza hufanya kila somo kuwa na furaha!”",
    accentColor: "#D946EF",
    lightBg: "#FDF4FF",
    borderColor: "#F0ABFC",
    badgeBg: "#FAE8FF",
    powersEn: ["Catchy Songs", "Reading & Tales", "Joyful Rhymes"],
    powersSw: ["Nyimbo Tamu", "Kusoma na Hadithi", "Mashairi ya Furaha"],
  },
  {
    id: 4,
    name: "Aisha",
    titleEn: "The Lightning Streak Champion",
    titleSw: "Bingwa wa Kasi na Changamoto",
    roleEn: "Speed Legend",
    roleSw: "Bingwa wa Kasi",
    badge: "⚡ Streak Master",
    catchphraseEn: "“Keep your streak fire burning bright every day!”",
    catchphraseSw: "“Washa moto wa ushindi kila siku bila kukosa!”",
    accentColor: "#D97706",
    lightBg: "#FFFBEB",
    borderColor: "#FBBF24",
    badgeBg: "#FEF3C7",
    powersEn: ["Speed Rounds", "Daily Streaks", "Quick Reflexes"],
    powersSw: ["Changamoto za Kasi", "Mfululizo wa Siku", "Weledi wa Haraka"],
  },
];

interface ScreenshotItem {
  id: string;
  source: any;
  tagEn: string;
  tagSw: string;
  titleEn: string;
  titleSw: string;
  descEn: string;
  descSw: string;
  featuresEn: string[];
  featuresSw: string[];
  badgeBg: string;
  badgeColor: string;
}

const SCREENSHOTS: ScreenshotItem[] = [
  {
    id: "home",
    source: homeAdventureScreenshot,
    tagEn: "ADVENTURE HUB",
    tagSw: "KITOVU CHA SAFARI",
    titleEn: "Daily Stepping-Stone Path",
    titleSw: "Njia ya Mawe ya Hatua",
    descEn:
      "Walk the colourful stepping-stone trail, keep your weekday streak on fire, collect XP and stars, and meet friendly flying creatures!",
    descSw:
      "Tembea kwenye njia yenye mawe ya rangi, washa moto wa streak ya kila siku, jikusanyie nyota na pointi, na ufurahie wanyama wazuri!",
    featuresEn: ["🔥 Daily Fire Streak", "⭐ Star & XP Counters", "🦜 Animated Flying Parrot", "🎮 Big 3D Play Button"],
    featuresSw: ["🔥 Moto wa Streak ya Kila Siku", "⭐ Vihesabu vya Nyota na XP", "🦜 Kasuku Anayeruka kwa Uhai", "🎮 Kitufe Kikubwa cha 3D"],
    badgeBg: "#FEF3C7",
    badgeColor: "#B45309",
  },
  {
    id: "mwanza",
    source: mwanzaLandScreenshot,
    tagEn: "SCENIC PLAY LANDS",
    tagSw: "MAENEO YA KUTALII",
    titleEn: "Lake Victoria Mwanza Adventure",
    titleSw: "Safari ya Ziwa Victoria Mwanza",
    descEn:
      "Experience breathtaking Tanzanian landscapes! Island-hop on Lake Victoria with boats, pools, countdown challenge clocks, and 3-heart lives.",
    descSw:
      "Shuhudia uzuri wa asili ya Tanzania! Vumbua visiwa vya Ziwa Victoria ukiwa na mashua, saa ya kuhesabu sekunde, na maisha 3 ya mioyo.",
    featuresEn: ["🌊 Real Tanzanian Scenery", "⏱️ 50-Second Brain Rush", "❤️ 3-Hearts Game Life", "⛵ Island Exploration"],
    featuresSw: ["🌊 Mandhari Halisi ya Tanzania", "⏱️ Mbio za Sekunde 50", "❤️ Maisha 3 ya Mioyo", "⛵ Ugunduzi wa Visiwani"],
    badgeBg: "#DBEAFE",
    badgeColor: "#1D4ED8",
  },
  {
    id: "kilimanjaro",
    source: kilimanjaroGameScreenshot,
    tagEn: "VISUAL PUZZLES",
    tagSw: "MAFUMBO YA PICHA",
    titleEn: "Mount Kilimanjaro Treehouse",
    titleSw: "Mti wa Mafumbo Kilimanjaro",
    descEn:
      "Vibrant jungle treehouse puzzles! Kids identify everyday objects like spoons, cups, and plates with cheerful audio and instant rewards.",
    descSw:
      "Mafumbo ya kupendeza kwenye mti wa msituni! Watoto wanatambua vitu vya kila siku kama kijiko, kikombe na sahani kwa furaha tele.",
    featuresEn: ["🏡 Wooden Jungle Treehouse", "🥄 Real-World Object Cards", "🎉 Instant Reward Sounds", "📚 Nursery to Grade 6"],
    featuresSw: ["🏡 Mti wa Msituni wa Mbao", "🥄 Kadi za Picha Halisi", "🎉 Sauti za Ushindi", "📚 Chekechea hadi Darasa 6"],
    badgeBg: "#DCFCE7",
    badgeColor: "#15803D",
  },
];

export default function WelcomeScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [webViewportWidth, setWebViewportWidth] = useState(0);
  const [hasMounted, setHasMounted] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "web") return;
    setHasMounted(true);
    const updateViewportWidth = () => {
      setWebViewportWidth(window.innerWidth || document.documentElement.clientWidth);
    };
    updateViewportWidth();
    window.addEventListener("resize", updateViewportWidth);
    return () => window.removeEventListener("resize", updateViewportWidth);
  }, []);
  const responsiveWidth = Platform.OS === "web" ? Math.max(width, webViewportWidth) : width;
  const canApplyWebBreakpoints = Platform.OS !== "web" || hasMounted;
  const isLargeScreen = canApplyWebBreakpoints && responsiveWidth >= 960;
  const isTablet = canApplyWebBreakpoints && responsiveWidth >= 640;
  const showQrPanel = Platform.OS === "web" && canApplyWebBreakpoints && responsiveWidth >= 1280;
  const isMobileWeb = Platform.OS === "web" && canApplyWebBreakpoints && responsiveWidth < 640;
  const { language, setLanguage } = useKidoLanguage();

  const [selectedHero, setSelectedHero] = useState<SelectedPlayer>(1);
  const [activeScreenshotIndex, setActiveScreenshotIndex] = useState(0);
  const [qrPanelExpanded, setQrPanelExpanded] = useState(true);
  const [mobileGetKidoVisible, setMobileGetKidoVisible] = useState(false);
  const lastScrollY = useRef(0);
  const mobileBarTranslateY = useRef(new Animated.Value(72)).current;
  const mobileBarOpacity = useRef(new Animated.Value(0)).current;
  const [pricingPlans, setPricingPlans] = useState<SubscriptionPlan[]>(DEFAULT_PRICING_PLANS);

  const handleWelcomeScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const nextScrollY = event.nativeEvent.contentOffset.y;
    if (isMobileWeb) {
      if (nextScrollY <= 40) {
        setMobileGetKidoVisible(false);
      } else if (nextScrollY > lastScrollY.current + 2) {
        setMobileGetKidoVisible(true);
      } else if (nextScrollY < lastScrollY.current - 2) {
        setMobileGetKidoVisible(false);
      }
    }
    lastScrollY.current = nextScrollY;
  };

  useEffect(() => {
    if (!isMobileWeb) {
      lastScrollY.current = 0;
      setMobileGetKidoVisible(false);
    }
  }, [isMobileWeb]);

  useEffect(() => {
    const animation = Animated.parallel([
      Animated.timing(mobileBarTranslateY, {
        toValue: mobileGetKidoVisible ? 0 : 72,
        duration: mobileGetKidoVisible ? 240 : 180,
        useNativeDriver: true,
      }),
      Animated.timing(mobileBarOpacity, {
        toValue: mobileGetKidoVisible ? 1 : 0,
        duration: mobileGetKidoVisible ? 220 : 160,
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [mobileBarOpacity, mobileBarTranslateY, mobileGetKidoVisible]);

  useEffect(() => {
    let active = true;
    void getSubscriptionPlans()
      .then((plans) => {
        if (active && plans.length) setPricingPlans(plans);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  // Preloading & Skeleton Loading state
  const [imagesLoaded, setImagesLoaded] = useState(false);
  const [skeletonDone, setSkeletonDone] = useState(false);
  const [stage, setStage] = useState(0); // 0: none, 1: upper, 2: mid, 3: lower
  const skeletonOpacity = useRef(new Animated.Value(1)).current;
  // Helper to choose high- or low-resolution asset based on current stage
  const getAsset = (high, low, requiredStage) => (stage >= requiredStage ? high : low);

  // Reduced-motion preference
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
    return () => sub.remove();
  }, []);

  // Animations
  const floatAnim = useRef(new Animated.Value(0)).current;
  const floatAnimReverse = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const heroCardScales = useRef<{ [key: number]: Animated.Value }>({
    1: new Animated.Value(1),
    2: new Animated.Value(1),
    3: new Animated.Value(1),
    4: new Animated.Value(1),
  }).current;

  // Preload all welcome assets and gracefully reveal screen
  useEffect(() => {
    let active = true;
    const startTime = Date.now();

    const preloadImages = async () => {
      try {
        await Asset.loadAsync(WELCOME_PRELOAD_ASSETS);
      } catch {
        // Fallback gracefully if any single asset fails to prefetch
      }

      // Smooth minimum display duration (400ms) to prevent awkward brief visual flash
      const elapsed = Date.now() - startTime;
      const minDelay = 400;
      if (elapsed < minDelay) {
        await new Promise((r) => setTimeout(r, minDelay - elapsed));
      }

      if (!active) return;
      setImagesLoaded(true);

      Animated.timing(skeletonOpacity, {
        toValue: 0,
        duration: 350,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished && active) {
          setSkeletonDone(true);
        }
      });
    };

    void preloadImages();

    return () => {
      active = false;
    };
  }, [skeletonOpacity]);

  // Load existing player selection from storage
  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem("kido.player").then((val) => {
      if (active && val) {
        const parsed = parseSelectedPlayer(val);
        if (parsed) setSelectedHero(parsed);
      }
    }).catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  // Floating & pulsing animations
  useEffect(() => {
    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: -10,
          duration: 1800,
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 1800,
          useNativeDriver: true,
        }),
      ]),
    );

    const floatReverseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnimReverse, {
          toValue: 8,
          duration: 2100,
          useNativeDriver: true,
        }),
        Animated.timing(floatAnimReverse, {
          toValue: 0,
          duration: 2100,
          useNativeDriver: true,
        }),
      ]),
    );

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.05,
          duration: 1100,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1100,
          useNativeDriver: true,
        }),
      ]),
    );

    floatLoop.start();
    floatReverseLoop.start();
    pulseLoop.start();

    return () => {
      floatLoop.stop();
      floatReverseLoop.stop();
      pulseLoop.stop();
    };
  }, [floatAnim, floatAnimReverse, pulseAnim, reduceMotion]);

  const handleSelectHero = (heroId: SelectedPlayer) => {
    setSelectedHero(heroId);
    void AsyncStorage.setItem("kido.player", String(heroId)).catch(() => undefined);

    const scaleAnim = heroCardScales[heroId];
    if (scaleAnim) {
      Animated.sequence([
        Animated.timing(scaleAnim, { toValue: 0.93, duration: 90, useNativeDriver: true }),
        Animated.spring(scaleAnim, { toValue: 1.04, friction: 3, tension: 120, useNativeDriver: true }),
        Animated.spring(scaleAnim, { toValue: 1, friction: 4, useNativeDriver: true }),
      ]).start();
    }
  };

  const handleStartPlaying = () => {
    router.push("/home");
  };

  const isSw = language === "SW";

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, isMobileWeb && styles.scrollContentWithFloatingCta]}
        onScroll={handleWelcomeScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Navbar */}
        <View style={[styles.navbar, isLargeScreen && styles.navbarWide]}>
          <View style={styles.navLogoContainer}>
            <KidoAnimatedLogo capHeight={36} delay={200} />
          </View>

          <View style={styles.navActions}>
            {/* Language Switcher Pill */}
            <Pressable
              style={styles.langPill}
              accessibilityRole="button"
              accessibilityLabel="Switch Language"
              onPress={() => {
                setLanguage(isSw ? "EN" : "SW");
              }}
            >
              <AppText translate={false} style={[styles.langText, !isSw && styles.langActive]}>
                🇬🇧 EN
              </AppText>
              <View style={styles.langDivider} />
              <AppText translate={false} style={[styles.langText, isSw && styles.langActive]}>
                🇹🇿 SW
              </AppText>
            </Pressable>

            {Platform.OS === "web" ? (
              <Pressable
                style={styles.navTeacherButton}
                accessibilityRole="link"
                onPress={() => router.push("/teacher" as Href)}
              >
                <AppText translate={false} style={styles.navTeacherButtonText}>
                  {isSw ? "Kwa Walimu" : "For Teachers"}
                </AppText>
              </Pressable>
            ) : null}

          </View>
        </View>

        {/* HERO SECTION WITH PHONE PREVIEW & SQUAD */}
        <View style={[styles.heroSection, isLargeScreen && styles.heroSectionWide]}>
          {/* Animated Sun & Flying Parrot Decor */}
          <View style={styles.sunDecor}>
            <LottieView
              source={require("../assets/sun.json")}
              autoPlay
              loop
              style={styles.sunLottie}
              resizeMode="contain"
            />
          </View>

          <View style={styles.parrotDecor}>
            <LottieView
              source={require("../assets/animals/parrot.json")}
              autoPlay
              loop
              style={styles.parrotLottie}
              resizeMode="contain"
            />
          </View>

          <View style={[styles.heroContentGrid, isLargeScreen && styles.heroContentGridWide]}>
            {/* Left Column: Headlines, CTA, Avatars */}
            <View style={[styles.heroLeftCol, isLargeScreen && styles.heroLeftColWide]}>
              {/* Big Headline */}
              <AppText translate={false} accessibilityRole="header" style={styles.heroTitle}>
                {isSw ? "Michezo ya Kujifunza ya Watoto.  Karibu Kido!" : "Fun Educational Games for Kids.  Welcome to Kido!"}
              </AppText>
              <AppText translate={false} style={styles.heroSubtitle}>
                {isSw
                  ? "Safari ya kujifunza ya mwisho kwa akili zenye hamu ya kujua! Gundua ulimwengu wa ajabu, cheza michezo ya kujifunza, tatua changamoto za kufurahisha, imba nyimbo za furaha, na upate nyota zenye kung'aa huku ukijifunza kwa kucheza."
                  : "The ultimate learning adventure for curious minds! Explore magical worlds, play educational games, solve fun challenges, sing joyful songs, and earn shining stars while learning through play."}
              </AppText>

              {/* Action Buttons */}
              <View style={styles.heroButtonsWrap}>
                <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
                  <Pressable
                    style={styles.primaryCtaButton}
                    accessibilityRole={Platform.OS === "web" ? "link" : "button"}
                    accessibilityLabel={Platform.OS === "web" ? (isSw ? "Pata Kido kwenye Google Play" : "Get Kido from Google Play") : undefined}
                    onPress={() => {
                      if (Platform.OS === "web") {
                        void Linking.openURL(GOOGLE_PLAY_URL).catch(() => undefined);
                      } else {
                        handleStartPlaying();
                      }
                    }}
                  >
                    <AppText translate={false} style={styles.primaryCtaText}>
                      {Platform.OS === "web"
                        ? isSw ? "Pata Kido" : "Get Kido"
                        : isSw ? "Anza Safari Sasa!" : "Start Adventure!"}
                    </AppText>
                  </Pressable>
                </Animated.View>
              </View>

            </View>

            {/* Right Column: Hero Smartphone Showcase */}
            <View style={[styles.heroRightCol, isLargeScreen && styles.heroRightColWide]}>
              <Animated.View
                style={[
                  styles.phoneShowcaseContainer,
                  { transform: [{ translateY: floatAnim }] },
                ]}
              >
                {/* Floating Badges Around the Phone */}
                <Animated.View
                  style={[
                    styles.floatingStatBadge,
                    styles.floatingStatTopLeft,
                    { transform: [{ translateY: floatAnimReverse }] },
                  ]}
                >
                  <Image source={lightningIcon} style={styles.floatingStatIcon} resizeMode="contain" />
                  <View>
                    <AppText translate={false} style={styles.floatingStatNum}>
                      1,105 XP
                    </AppText>
                    <AppText translate={false} style={styles.floatingStatLabel}>
                      Level Power
                    </AppText>
                  </View>
                </Animated.View>

                <Animated.View
                  style={[
                    styles.floatingStatBadge,
                    styles.floatingStatBottomRight,
                    { transform: [{ translateY: floatAnimReverse }] },
                  ]}
                >
                  <Image source={starIcon} style={styles.floatingStatIcon} resizeMode="contain" />
                  <View>
                    <AppText translate={false} style={styles.floatingStatNum}>
                      34 Stars
                    </AppText>
                    <AppText translate={false} style={styles.floatingStatLabel}>
                      Golden Trophies
                    </AppText>
                  </View>
                </Animated.View>

                <Animated.View
                  style={[
                    styles.floatingStatBadge,
                    styles.floatingStatBottomLeft,
                    { transform: [{ translateY: floatAnim }] },
                  ]}
                >
                  <Image source={fireIcon} style={styles.floatingStatIcon} resizeMode="contain" />
                  <View>
                    <AppText translate={false} style={styles.floatingStatNum}>
                      Streak Fire
                    </AppText>
                    <AppText translate={false} style={styles.floatingStatLabel}>
                      Every Weekday
                    </AppText>
                  </View>
                </Animated.View>

                {/* Smartphone Device Frame */}
                <View style={styles.phoneFrame}>
                  {/* Phone Speaker Notch */}
                  <View style={styles.phoneSpeaker} />
                  {/* Real Screen Image */}
                  <Image
                    source={homeAdventureScreenshot}
                    style={styles.phoneScreenImage}
                    resizeMode="cover"
                  />
                  {/* Glossy Reflection overlay */}
                  <View style={styles.phoneGlassShine} pointerEvents="none" />
                </View>
              </Animated.View>
            </View>
          </View>

          {/* Quick Stats Banner */}
          <View style={styles.highlightRow}>
            <View style={styles.highlightCard}>
              <Image source={starIcon} style={styles.highlightIcon} resizeMode="contain" />
              <AppText translate={false} style={styles.highlightNum}>
                5,000+
              </AppText>
              <AppText translate={false} style={styles.highlightLabel}>
                {isSw ? "Maswali ya Picha" : "Visual Puzzles"}
              </AppText>
            </View>

            <View style={styles.highlightCard}>
              <Image source={mapIcon} style={styles.highlightIcon} resizeMode="contain" />
              <AppText translate={false} style={styles.highlightNum}>
                2
              </AppText>
              <AppText translate={false} style={styles.highlightLabel}>
                {isSw ? "Maeneo ya Tanzania" : "Tanzania Lands"}
              </AppText>
            </View>

            <View style={styles.highlightCard}>
              <Image source={fireIcon} style={styles.highlightIcon} resizeMode="contain" />
              <AppText translate={false} style={styles.highlightNum}>
                Daily
              </AppText>
              <AppText translate={false} style={styles.highlightLabel}>
                {isSw ? "Moto wa Streak" : "Daily Streaks"}
              </AppText>
            </View>

            <View style={styles.highlightCard}>
              <Image source={crownIcon} style={styles.highlightIcon} resizeMode="contain" />
              <AppText translate={false} style={styles.highlightNum}>
                Top 1
              </AppText>
              <AppText translate={false} style={styles.highlightLabel}>
                {isSw ? "Nafasi ya Shule" : "School Rank"}
              </AppText>
            </View>
          </View>
        </View>

        {/* SECTION 2: LIVE GAMEPLAY GALLERY (THE 3 SCREENSHOTS) */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeaderWrap}>
            <View style={[styles.sectionTag, { backgroundColor: "#FEF3C7" }]}>
              <AppText translate={false} style={[styles.sectionTagText, { color: "#B45309" }]}>
                {isSw ? "PICHA HALISI ZA MCHEZO" : "ACTUAL GAMEPLAY SNEAK PEEK"}
              </AppText>
            </View>
            <AppText translate={false} style={styles.sectionTitle}>
              {isSw ? "Tazama Ndani ya Mchezo wa Kido!" : "Look Inside the Kido Adventure!"}
            </AppText>
            <AppText translate={false} style={styles.sectionSubtitle}>
              {isSw
                ? "Hizi ni picha halisi za mchezo! Njia za mawe, maeneo mazuri ya ziwa, na mafumbo ya picha za mitini."
                : "Real screens from the app! Explore stepping-stone adventures, scenic lake vistas, and interactive treehouse challenges."}
            </AppText>

            {/* Interactive Screen Tab Pills */}
            <View style={styles.screenshotTabsRow}>
              {SCREENSHOTS.map((s, idx) => {
                const isActive = activeScreenshotIndex === idx;
                return (
                  <Pressable
                    key={s.id}
                    style={[
                      styles.screenshotTabPill,
                      isActive && styles.screenshotTabPillActive,
                      { borderColor: s.badgeColor },
                    ]}
                    onPress={() => {
                      setActiveScreenshotIndex(idx);
                    }}
                  >
                    <AppText
                      translate={false}
                      style={[
                        styles.screenshotTabPillText,
                        isActive && styles.screenshotTabPillTextActive,
                      ]}
                    >
                      {isSw ? s.tagSw : s.tagEn}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* 3 Smartphone Mockup Showcase */}
          <View style={[styles.screensRow, isLargeScreen && styles.screensRowWide]}>
            {SCREENSHOTS.map((screen, sIdx) => {
              const isSpotlight = activeScreenshotIndex === sIdx;
              return (
                <View
                  key={screen.id}
                  style={[
                    styles.screenShowcaseCard,
                    isTablet && styles.screenShowcaseCardTablet,
                    isLargeScreen && styles.screenShowcaseCardWide,
                    isSpotlight && styles.screenShowcaseCardSpotlight,
                  ]}
                >
                  {/* Smartphone Frame */}
                  <Pressable
                    onPress={() => {
                      setActiveScreenshotIndex(sIdx);
                    }}
                    style={styles.deviceFrame}
                  >
                    <View style={styles.phoneSpeaker} />
                    <Image
                      source={screen.source}
                      style={styles.deviceScreenImage}
                      resizeMode="cover"
                    />
                    <View style={styles.deviceGlass} pointerEvents="none" />
                  </Pressable>

                  {/* Info Card Below Phone */}
                  <View style={styles.deviceInfoBox}>
                    <View style={[styles.deviceBadge, { backgroundColor: screen.badgeBg }]}>
                      <AppText translate={false} style={[styles.deviceBadgeText, { color: screen.badgeColor }]}>
                        {isSw ? screen.tagSw : screen.tagEn}
                      </AppText>
                    </View>

                    <AppText translate={false} style={styles.deviceTitle}>
                      {isSw ? screen.titleSw : screen.titleEn}
                    </AppText>

                    <AppText translate={false} style={styles.deviceDesc}>
                      {isSw ? screen.descSw : screen.descEn}
                    </AppText>

                    {/* Feature tags */}
                    <View style={styles.deviceFeatureList}>
                      {(isSw ? screen.featuresSw : screen.featuresEn).map((f, fIdx) => (
                        <View key={fIdx} style={styles.deviceFeaturePill}>
                          <AppText translate={false} style={styles.deviceFeatureText}>
                            {f}
                          </AppText>
                        </View>
                      ))}
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        {/* SECTION 3: MEET THE 4 HEROES (MAIN REQUIREMENT) */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeaderWrap}>
            <View style={styles.sectionTag}>
              <AppText translate={false} style={styles.sectionTagText}>
                {isSw ? "KIKOSI CHETU CHA USHINDI" : "MEET YOUR SQUAD"}
              </AppText>
            </View>
            <AppText translate={false} style={styles.sectionTitle}>
              {isSw ? "Kutana na Mashujaa Wako 4!" : "Meet All 4 Kido Heroes!"}
            </AppText>
            <AppText translate={false} style={styles.sectionSubtitle}>
              {isSw
                ? "Kelvin, Musa, Neema na Aisha wapo tayari kuanza safari na wewe. Gusa shujaa umpendaye!"
                : "Kelvin, Musa, Neema, and Aisha are ready for the quest! Learn with their unique super skills."}
            </AppText>
          </View>

          {/* 4 Hero Cards Grid */}
          <View style={[styles.heroesGrid, isLargeScreen && styles.heroesGridWide]}>
            {HEROES.map((hero) => {
              const isSelected = selectedHero === hero.id;
              const scaleAnim = heroCardScales[hero.id];

              return (
                <Animated.View
                  key={hero.id}
                  style={[
                    styles.heroCardWrapper,
                    isTablet && styles.heroCardWrapperTablet,
                    isLargeScreen && styles.heroCardWrapperWide,
                    { transform: [{ scale: scaleAnim }] },
                  ]}
                >
                  <Pressable
                    style={[
                      styles.heroCard,
                      { backgroundColor: hero.lightBg, borderColor: hero.borderColor },
                      isSelected && styles.heroCardSelected,
                    ]}
                    onPress={() => handleSelectHero(hero.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Choose ${hero.name}`}
                  >
                    {/* Selected Badge Ribbon */}
                    {isSelected ? (
                      <View style={[styles.selectedRibbon, { backgroundColor: hero.accentColor }]}>
                        <AppText translate={false} style={styles.selectedRibbonText}>
                          {isSw ? "★ Shujaa Wako! ★" : "★ Your Buddy! ★"}
                        </AppText>
                      </View>
                    ) : null}

                    {/* Hero Big Avatar Artwork */}
                    <View style={styles.heroAvatarContainer}>
                      <PlayerAvatar player={hero.id} width={130} height={150} />
                    </View>

                    {/* Hero Name & Title */}
                    <View style={styles.heroCardBody}>
                      <AppText translate={false} style={[styles.heroName, { color: hero.accentColor }]}>
                        {hero.name}
                      </AppText>
                      <AppText translate={false} style={styles.heroRole}>
                        {isSw ? hero.roleSw : hero.roleEn}
                      </AppText>

                      <View style={[styles.heroBadgePill, { backgroundColor: hero.badgeBg }]}>
                        <AppText translate={false} style={[styles.heroBadgeText, { color: hero.accentColor }]}>
                          {hero.badge}
                        </AppText>
                      </View>

                      {/* Catchphrase Quote */}
                      <AppText translate={false} style={styles.heroCatchphrase}>
                        {isSw ? hero.catchphraseSw : hero.catchphraseEn}
                      </AppText>

                      {/* Super Skills */}
                      <View style={styles.heroSkillsRow}>
                        {(isSw ? hero.powersSw : hero.powersEn).map((skill, sIdx) => (
                          <View key={sIdx} style={styles.skillPill}>
                            <AppText translate={false} style={styles.skillPillText}>
                              • {skill}
                            </AppText>
                          </View>
                        ))}
                      </View>

                      {/* Choose Button */}
                      <Pressable
                        style={[
                          styles.chooseBuddyButton,
                          { backgroundColor: hero.accentColor },
                          isSelected && styles.chooseBuddyButtonActive,
                        ]}
                        onPress={() => handleSelectHero(hero.id)}
                      >
                        <AppText translate={false} style={styles.chooseBuddyButtonText}>
                          {isSelected
                            ? isSw ? "✓ Umechaguliwa!" : "✓ Selected Buddy!"
                            : isSw ? `Mchague ${hero.name}` : `Pick ${hero.name}`}
                        </AppText>
                      </Pressable>
                    </View>
                  </Pressable>
                </Animated.View>
              );
            })}
          </View>
        </View>

        {/* SECTION 4: EXPLORE MAGICAL LANDS */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeaderWrap}>
            <View style={[styles.sectionTag, { backgroundColor: "#DCFCE7" }]}>
              <AppText translate={false} style={[styles.sectionTagText, { color: "#15803D" }]}>
                {isSw ? "MAENEO YA AJABU" : "EXPLORE THE LANDS"}
              </AppText>
            </View>
            <AppText translate={false} style={styles.sectionTitle}>
              {isSw ? "Maeneo Halisi ya Tanzania!" : "Play in Real Tanzanian Worlds!"}
            </AppText>
            <AppText translate={false} style={styles.sectionSubtitle}>
              {isSw
                ? "Panda mlima mrefu zaidi Afrika au nenda kwenye mwambao wa Ziwa Victoria!"
                : "Climb Africa’s highest peak or sail the islands of Lake Victoria!"}
            </AppText>
          </View>

          <View style={[styles.landsRow, isLargeScreen && styles.landsRowWide]}>
            {/* Kilimanjaro Card */}
            <View style={[styles.landCard, isLargeScreen && styles.landCardWide]}>
              <Image source={kilimanjaroImage} style={styles.landImage} resizeMode="cover" />
              <View style={styles.landCardContent}>
                <View style={styles.landHeaderRow}>
                  <AppText translate={false} style={styles.landName}>
                    🏔️ Mount Kilimanjaro
                  </AppText>
                </View>
                <AppText translate={false} style={styles.landDescription}>
                  {isSw
                    ? "Safari ya misitu minene, njia za milima na changamoto za hisabati na sayansi hadi kilele cha theluji."
                    : "Journey from lush tropical rainforests to snow-capped peaks solving math, logic, and nature puzzles!"}
                </AppText>
                <View style={styles.landHighlights}>
                  <AppText translate={false} style={styles.landHighlightItem}>
                    🌲 {isSw ? "Misitu ya Asili" : "Rainforest Paths"}
                  </AppText>
                  <AppText translate={false} style={styles.landHighlightItem}>
                    ❄️ {isSw ? "Kilele cha Theluji" : "Snowy Summit"}
                  </AppText>
                  <AppText translate={false} style={styles.landHighlightItem}>
                    🎯 {isSw ? "Mafumbo ya Akili" : "Brain Puzzles"}
                  </AppText>
                </View>
              </View>
            </View>

            {/* Mwanza Card */}
            <View style={[styles.landCard, isLargeScreen && styles.landCardWide]}>
              <Image source={mwanzaImage} style={styles.landImage} resizeMode="cover" />
              <View style={styles.landCardContent}>
                <View style={styles.landHeaderRow}>
                  <AppText translate={false} style={styles.landName}>
                    🌊 Lake Victoria Mwanza
                  </AppText>
                </View>
                <AppText translate={false} style={styles.landDescription}>
                  {isSw
                    ? "Vumbua maajabu ya Rock City, safiri kwa mashua kisiwani na shinda maswali ya lugha na stadi za maisha."
                    : "Discover the legendary Rock City, explore tropical islands, and master language and life skills!"}
                </AppText>
                <View style={styles.landHighlights}>
                  <AppText translate={false} style={styles.landHighlightItem}>
                    🪨 {isSw ? "Miamba ya Rock City" : "Rock City Rocks"}
                  </AppText>
                  <AppText translate={false} style={styles.landHighlightItem}>
                    ⛵ {isSw ? "Visiwa vya Ziwa" : "Island Quests"}
                  </AppText>
                  <AppText translate={false} style={styles.landHighlightItem}>
                    🐟 {isSw ? "Hazina za Majini" : "Aquatic Treasures"}
                  </AppText>
                </View>
              </View>
            </View>
          </View>
        </View>

        {/* SECTION 5: EXCITING GAME FEATURES */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeaderWrap}>
            <View style={[styles.sectionTag, { backgroundColor: "#DCFCE7" }]}>
              <AppText translate={false} style={[styles.sectionTagText, { color: "#15803D" }]}>
                {isSw ? "MAMBO MAZURI YA KIDO" : "SUPER FUN FEATURES"}
              </AppText>
            </View>
            <AppText translate={false} style={styles.sectionTitle}>
              {isSw ? "Kwa Nini Watoto Wanapenda Kido?" : "Why Kids Love Playing Kido"}
            </AppText>
            <AppText translate={false} style={styles.sectionSubtitle}>
              {isSw
                ? "Mchezo wenye msisimko mkubwa na motisha kila hatua unayopiga!"
                : "Excitement, joy, and rewards built into every single quest."}
            </AppText>
          </View>

          <View style={[styles.featuresGrid, isLargeScreen && styles.featuresGridWide]}>
            {/* Feature 1: Daily Streak */}
            <View style={styles.featureBox}>
              <View style={[styles.featureIconWrap, { backgroundColor: "#FEF2F2" }]}>
                <Image source={fireIcon} style={styles.featureIcon} resizeMode="contain" />
              </View>
              <AppText translate={false} style={styles.featureTitle}>
                {isSw ? "Changamoto na Moto wa Streak" : "Daily Challenges & Fire Streaks"}
              </AppText>
              <AppText translate={false} style={styles.featureDesc}>
                {isSw
                  ? "Cheza kila siku kuanzia Jumatatu hadi Ijumaa kuwasha moto wako wa ushindi na kupata pointi za ziada!"
                  : "Play every weekday Monday to Friday, keep your fire streak blazing, and level up faster than ever!"}
              </AppText>
            </View>

            {/* Feature 2: Stars & Gifts */}
            <View style={styles.featureBox}>
              <View style={[styles.featureIconWrap, { backgroundColor: "#FEF9C3" }]}>
                <Image source={starIcon} style={styles.featureIcon} resizeMode="contain" />
              </View>
              <AppText translate={false} style={styles.featureTitle}>
                {isSw ? "Nyota, Pointi na Masanduku ya Zawadi" : "Shiny Stars & Mystery Gifts"}
              </AppText>
              <AppText translate={false} style={styles.featureDesc}>
                {isSw
                  ? "Kila jibu sahihi linakuletea nyota na pointi za radi (XP). Fungua masanduku ya zawadi maalum!"
                  : "Score stars and lightning XP for every correct answer. Unlock mystery gift chests loaded with surprises!"}
              </AppText>
            </View>

            {/* Feature 3: Songs & Music Videos */}
            <View style={styles.featureBox}>
              <View style={[styles.featureIconWrap, { backgroundColor: "#FDF4FF" }]}>
                <Image source={drumIcon} style={styles.featureIcon} resizeMode="contain" />
              </View>
              <AppText translate={false} style={styles.featureTitle}>
                {isSw ? "Nyimbo za Kujifunza na Video" : "Catchy Songs & Music Videos"}
              </AppText>
              <AppText translate={false} style={styles.featureDesc}>
                {isSw
                  ? "Imba na cheza muziki wenye hadithi, herufi, nambari na masomo yatakayokaa akilini kwa urahisi."
                  : "Sing, dance, and memorize school lessons with joyful animated music and vibrant beats."}
              </AppText>
            </View>

            {/* Feature 4: Leaderboard & School Ranks */}
            <View style={styles.featureBox}>
              <View style={[styles.featureIconWrap, { backgroundColor: "#EFF6FF" }]}>
                <Image source={crownIcon} style={styles.featureIcon} resizeMode="contain" />
              </View>
              <AppText translate={false} style={styles.featureTitle}>
                {isSw ? "Ubao wa Vinara wa Shule Yako" : "School & Regional Leaderboards"}
              </AppText>
              <AppText translate={false} style={styles.featureDesc}>
                {isSw
                  ? "Shirikiana na wanafunzi wenzako, pandisha jina la shule yako, na uwe kinara wa mkoa na taifa!"
                  : "Cheer with classmates, lift your school up the podium, and compete for top regional rank!"}
              </AppText>
            </View>
          </View>
        </View>

        {/* SECTION 6: HOW IT WORKS (EASY AS 1-2-3) */}
        <View style={styles.stepsSection}>
          <AppText translate={false} style={styles.stepsHeading}>
            {isSw ? "Rahisi Kama 1 - 2 - 3!" : "As Easy As 1 - 2 - 3!"}
          </AppText>

          <View style={[styles.stepsRow, isLargeScreen && styles.stepsRowWide]}>
            <View style={styles.stepCard}>
              <View style={[styles.stepCircle, { backgroundColor: "#F59E0B" }]}>
                <AppText translate={false} style={styles.stepNum}>
                  1
                </AppText>
              </View>
              <AppText translate={false} style={styles.stepTitle}>
                {isSw ? "Chagua Shujaa Wako" : "Pick Your Hero"}
              </AppText>
              <AppText translate={false} style={styles.stepText}>
                {isSw
                  ? "Mchague Kelvin, Musa, Neema au Aisha kuwa msaidizi wako."
                  : "Choose Kelvin, Musa, Neema, or Aisha as your buddy."}
              </AppText>
            </View>

            <View style={styles.stepCard}>
              <View style={[styles.stepCircle, { backgroundColor: "#0284C7" }]}>
                <AppText translate={false} style={styles.stepNum}>
                  2
                </AppText>
              </View>
              <AppText translate={false} style={styles.stepTitle}>
                {isSw ? "Chagua Darasa na Eneo" : "Pick Grade & Land"}
              </AppText>
              <AppText translate={false} style={styles.stepText}>
                {isSw
                  ? "Maswali yanalengwa mahususi kwa darasa lako (Darasa la 1 hadi 6)."
                  : "Curriculum questions perfectly matched to primary grades 1 to 6."}
              </AppText>
            </View>

            <View style={styles.stepCard}>
              <View style={[styles.stepCircle, { backgroundColor: "#10B981" }]}>
                <AppText translate={false} style={styles.stepNum}>
                  3
                </AppText>
              </View>
              <AppText translate={false} style={styles.stepTitle}>
                {isSw ? "Cheza na Ushinde!" : "Play, Win & Grow!"}
              </AppText>
              <AppText translate={false} style={styles.stepText}>
                {isSw
                  ? "Pata nyota, ongeza alama za shule na uwe shujaa wa darasa!"
                  : "Collect stars, earn gifts, boost your school, and become a champion!"}
              </AppText>
            </View>
          </View>
        </View>

        {/* SECTION 7: FOR PARENTS & TEACHERS */}
        <View style={styles.parentsSection}>
          <View style={styles.parentsCard}>
            <View style={styles.parentsBadge}>
              <AppText translate={false} style={styles.parentsBadgeText}>
                🛡️ {isSw ? "KWA WAZAZI NA WALIMU" : "FOR PARENTS & EDUCATORS"}
              </AppText>
            </View>
            <AppText translate={false} style={styles.parentsTitle}>
              {isSw
                ? "Mazingira Salama, Yasiyo na Matangazo, Yenye Maadili"
                : "100% Safe, Ad-Free & Curriculum-Aligned"}
            </AppText>
            <AppText translate={false} style={styles.parentsDesc}>
              {isSw
                ? "Kido imeundwa kusaidia wanafunzi wa shule za msingi kupenda kusoma kwa hiari. Inazingatia mtaala rasmi, inasaidia lugha zote mbili (Kiingereza na Kiswahili), na inalinda faragha ya mtoto kikamilifu."
                : "Kido empowers young learners to embrace education through joy. Built to match school curricula with bilingual support (English & Swahili), zero distracting third-party ads, and secure kid-first design."}
            </AppText>

            <View style={styles.parentCheckGrid}>
              <View style={styles.parentCheckItem}>
                <Image source={require("../assets/correct2.png")} style={styles.checkIcon} resizeMode="contain" />
                <AppText translate={false} style={styles.checkText}>
                  {isSw ? "Bila matangazo yoyote ya biashara" : "Zero third-party advertisements"}
                </AppText>
              </View>
              <View style={styles.parentCheckItem}>
                <Image source={require("../assets/correct2.png")} style={styles.checkIcon} resizeMode="contain" />
                <AppText translate={false} style={styles.checkText}>
                  {isSw ? "Inafaa masomo ya Darasa la 1 - 6" : "Aligned to Primary Grades 1 to 6"}
                </AppText>
              </View>
              <View style={styles.parentCheckItem}>
                <Image source={require("../assets/correct2.png")} style={styles.checkIcon} resizeMode="contain" />
                <AppText translate={false} style={styles.checkText}>
                  {isSw ? "Lugha ya Kiswahili na Kiingereza" : "Full English & Swahili support"}
                </AppText>
              </View>
              <View style={styles.parentCheckItem}>
                <Image source={require("../assets/correct2.png")} style={styles.checkIcon} resizeMode="contain" />
                <AppText translate={false} style={styles.checkText}>
                  {isSw ? "Inafanya kazi kwenye simu na kompyuta" : "Works on phones, tablets & web"}
                </AppText>
              </View>
            </View>
          </View>
        </View>

        {/* Kido Plus plans */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeaderWrap}>
            <View style={[styles.sectionTag, { backgroundColor: "#E8F4E8" }]}>
              <AppText translate={false} style={[styles.sectionTagText, { color: "#317B4B" }]}>
                {isSw ? "KIDO PLUS" : "KIDO PLUS"}
              </AppText>
            </View>
            <AppText translate={false} accessibilityRole="header" style={styles.sectionTitle}>
              {isSw ? "Endelea na safari yako ya kujifunza" : "Keep the learning adventure going"}
            </AppText>
            <AppText translate={false} style={styles.sectionSubtitle}>
              {isSw ? "Watumiaji wapya hupata siku 7 za kujaribu bila malipo." : "New learners get 7 days free to explore Kido Plus."}
            </AppText>
          </View>

          <View
            style={[
              styles.pricingGrid,
              isTablet && styles.pricingGridTablet,
              isLargeScreen && styles.pricingGridWide,
            ]}
          >
            {[...pricingPlans].sort((a, b) => a.duration - b.duration).map((plan) => {
              const isHalfYear = plan.code === "half-year";
              const isYear = plan.code === "year";
              const periodLabel = plan.duration === 1
                ? (isSw ? "MWEZI 1" : "1 MONTH")
                : plan.duration === 6
                  ? (isSw ? "MIEZI 6" : "6 MONTHS")
                  : plan.duration === 12
                    ? (isSw ? "MWAKA 1" : "1 YEAR")
                    : plan.name.toUpperCase();
              return (
                <View
                  key={plan.id}
                  style={[
                    styles.pricingCard,
                    isTablet && styles.pricingCardTablet,
                    isLargeScreen && styles.pricingCardWide,
                    isHalfYear && styles.pricingCardFeatured,
                    isYear && styles.pricingCardBest,
                  ]}
                >
                  <View style={styles.pricingBadgeSlot}>
                    {isHalfYear || isYear ? (
                      <View style={[styles.pricingBadge, isYear && styles.pricingBadgeBest]}>
                        <AppText
                          translate={false}
                          style={[styles.pricingBadgeText, isYear && styles.pricingBadgeBestText]}
                        >
                          {isYear
                            ? (isSw ? "THAMANI BORA" : "BEST VALUE")
                            : (isSw ? "OKOA 17%" : "SAVE 17%")}
                        </AppText>
                      </View>
                    ) : null}
                  </View>
                  <AppText translate={false} style={styles.pricingPeriod}>
                    {periodLabel}
                  </AppText>
                  <View style={styles.pricingAmountRow}>
                    <AppText translate={false} style={styles.pricingCurrency}>
                      {plan.currency}
                    </AppText>
                    <AppText translate={false} style={styles.pricingAmount}>
                      {plan.price.toLocaleString("en-TZ")}
                    </AppText>
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        {/* SECTION 8: GRAND FINALE CALL TO ACTION */}
        <View style={styles.grandCtaContainer}>
          <View style={styles.grandCtaCard}>
            <View style={styles.grandCtaSquadRow}>
              {HEROES.map((h) => (
                <View key={h.id} style={styles.grandCtaAvatarWrap}>
                  <PlayerAvatar player={h.id} width={68} height={78} />
                </View>
              ))}
            </View>

            <AppText translate={false} style={styles.grandCtaTitle}>
              {isSw ? "Uko Tayari Kuanza Safari?" : "Ready for the Greatest Adventure?"}
            </AppText>

            <AppText translate={false} style={styles.grandCtaSub}>
              {isSw
                ? "Kelvin, Musa, Neema na Aisha wanakungoja! Jiunge na maelfu ya watoto wanaofurahia kujifunza leo."
                : "Kelvin, Musa, Neema, and Aisha are waiting for you! Join thousands of happy learners today."}
            </AppText>

            <Pressable
              style={styles.grandCtaButton}
              accessibilityRole="button"
              onPress={handleStartPlaying}
            >
              <AppText translate={false} style={styles.grandCtaButtonText}>
                {isSw ? "Cheza Kido Sasa Hivi! 🎮" : "Play Kido Right Now! 🎮"}
              </AppText>
            </Pressable>
          </View>
        </View>

        {/* Footer */}
        <View style={styles.footer}>
          <View style={styles.contactInfoCard}>
            <View style={styles.contactInfoHeader}>
              <View style={styles.contactInfoHeading}>
                <AppText translate={false} style={styles.contactInfoEyebrow}>SAYARI SOFTWARE</AppText>
                <AppText translate={false} style={styles.contactInfoTitle}>
                  {isSw ? "Wasiliana Nasi" : "Contact Info"}
                </AppText>
              </View>
            </View>
            <View style={styles.contactInfoDivider} />
            <View style={styles.contactInfoAddressRow}>
              <Image source={gpsLocationIcon} style={styles.contactInfoRowIcon} resizeMode="contain" />
              <AppText translate={false} style={styles.contactInfoText}>
                Mazizini, Ukonga, Dar es Salaam, Tanzania
              </AppText>
            </View>
            <View style={styles.contactInfoActions}>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel="Call +255 723 296 211"
                onPress={() => {
                  void Linking.openURL("tel:+255723296211").catch(() => undefined);
                }}
                style={styles.contactInfoAction}
              >
                <AppText translate={false} style={styles.contactInfoActionIcon}>📞</AppText>
                <AppText translate={false} style={styles.contactInfoEmail}>+255 723 296 211</AppText>
              </Pressable>
              {[
                { email: "info@sayarisoftware.com", label: "info@sayarisoftware.com", icon: "✉️" },
                { email: "support@sayarisoftware.com", label: "support@sayarisoftware.com", icon: "🛟" },
              ].map(({ email, label, icon }) => (
              <Pressable
                key={email}
                accessibilityRole="link"
                accessibilityLabel={`Email ${email}`}
                onPress={() => {
                  void Linking.openURL(`mailto:${email}`).catch(() => undefined);
                }}
                style={styles.contactInfoAction}
              >
                <AppText translate={false} style={styles.contactInfoActionIcon}>{icon}</AppText>
                <AppText translate={false} style={styles.contactInfoEmail}>{label}</AppText>
              </Pressable>
              ))}
            </View>
            <View style={styles.contactInfoDivider} />
            <View style={styles.contactInfoSocialRow}>
              {[
                { name: "Facebook", mark: "f", color: "#1877F2", url: "https://www.facebook.com/SayariSoftware/" },
                {
                  name: "Instagram",
                  color: "#C13584",
                  url: "https://www.instagram.com/sayarisoftware?mdxt=MWNicjdwYmVyZW5lOA==",
                },
                {
                  name: "WhatsApp",
                  color: "#25D366",
                  url: "https://wa.me/255723296211",
                },
              ].map(({ name, mark, color, url }) => (
                <Pressable
                  key={name}
                  accessibilityRole={url ? "link" : "image"}
                  accessibilityLabel={`Sayari Software on ${name}`}
                  onPress={url ? () => {
                    void Linking.openURL(url).catch(() => undefined);
                  } : undefined}
                  style={[styles.contactInfoSocialButton, { backgroundColor: color }]}
                >
                  {name === "Instagram" ? (
                    <Svg width={23} height={23} viewBox="0 0 24 24" fill="none" accessibilityLabel="Instagram icon">
                      <Defs>
                        <LinearGradient id="instagramGradient" x1="2" y1="22" x2="22" y2="2" gradientUnits="userSpaceOnUse">
                          <Stop stopColor="#FFD776" />
                          <Stop offset="0.5" stopColor="#F56040" />
                          <Stop offset="1" stopColor="#C13584" />
                        </LinearGradient>
                      </Defs>
                      <Path d="M7 2.75h10A4.25 4.25 0 0 1 21.25 7v10A4.25 4.25 0 0 1 17 21.25H7A4.25 4.25 0 0 1 2.75 17V7A4.25 4.25 0 0 1 7 2.75Z" stroke="url(#instagramGradient)" strokeWidth={2.2} />
                      <Circle cx={12} cy={12} r={4.1} stroke="url(#instagramGradient)" strokeWidth={2.2} />
                      <Circle cx={17.65} cy={6.45} r={1.25} fill="#FFD776" />
                    </Svg>
                  ) : name === "WhatsApp" ? (
                    <Svg width={23} height={23} viewBox="0 0 24 24" fill="none" accessibilityLabel="WhatsApp icon">
                      <Path d="M20.5 11.7a8.45 8.45 0 0 1-12.48 7.42L3 20.5l1.42-4.9A8.45 8.45 0 1 1 20.5 11.7Z" stroke="#FFFFFF" strokeWidth={1.8} strokeLinejoin="round" />
                      <Path d="M8.2 7.8c.2-.45.42-.46.7-.47h.6c.2 0 .42.03.57.4l.8 1.9c.08.2.06.4-.06.58l-.57.72c-.14.16-.22.3-.08.55.15.25.64 1.05 1.38 1.7.96.85 1.77 1.12 2.02 1.24.25.12.4.1.55-.08l.82-.98c.18-.22.37-.27.6-.17l1.85.88c.27.13.45.2.52.34.07.14.07.8-.2 1.57-.27.77-1.47 1.38-2.04 1.43-.52.05-1.17.07-1.88-.16-.43-.14-.98-.32-1.69-.63-2.98-1.29-4.92-4.31-5.07-4.51-.15-.2-1.21-1.61-1.21-3.08 0-1.47.77-2.2 1.05-2.5Z" fill="#FFFFFF" />
                    </Svg>
                  ) : (
                    <AppText translate={false} style={styles.contactInfoSocialIcon}>{mark}</AppText>
                  )}
                </Pressable>
              ))}
            </View>
          </View>
          <KidoAnimatedLogo capHeight={30} autoPlay={false} style={{ marginBottom: 8 }} />
          <AppText translate={false} style={styles.footerCopy}>
            © {new Date().getFullYear()} Kido. {isSw ? "Haki zote zimehifadhiwa." : "All rights reserved."}
          </AppText>
          <Pressable
            onPress={() => {
              router.push("/privacy-policy");
            }}
            accessibilityRole="link"
            accessibilityLabel="Privacy Policy"
            style={{ marginVertical: 4 }}
          >
            <AppText translate={false} style={[styles.footerCopy, { color: "#D97706", textDecorationLine: "underline" }]}>
              {isSw ? "Sera ya Faragha (Privacy Policy)" : "Privacy Policy"}
            </AppText>
          </Pressable>
          <Pressable
            onPress={() => {
              router.push("/account-deletion" as Href);
            }}
            accessibilityRole="link"
            accessibilityLabel="Account and Data Deletion"
            style={{ marginVertical: 4 }}
          >
            <AppText translate={false} style={[styles.footerCopy, { color: "#D97706", textDecorationLine: "underline" }]}>
              {isSw ? "Kufuta Akaunti na Data" : "Account and Data Deletion"}
            </AppText>
          </Pressable>
          <AppText translate={false} style={styles.footerMadeWith}>
            {isSw ? "Imeundwa kwa upendo kwa ajili ya watoto ❤️" : "Made with love for happy kids ❤️"}
          </AppText>
        </View>
      </ScrollView>

      {showQrPanel && (
        <View style={styles.qrDownloadPanel}>
          <View style={styles.qrPanelHeader}>
            <AppText translate={false} style={styles.qrPanelTitle}>
              {isSw ? "Pata Kido" : "Get Kido"}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={qrPanelExpanded ? "Collapse app download QR code" : "Expand app download QR code"}
              accessibilityState={{ expanded: qrPanelExpanded }}
              onPress={() => setQrPanelExpanded((expanded) => !expanded)}
              style={styles.qrPanelToggle}
            >
              <AppText translate={false} style={styles.qrPanelToggleText}>
                {qrPanelExpanded ? "×" : "‹"}
              </AppText>
            </Pressable>
          </View>
          {qrPanelExpanded ? (
            <View style={styles.qrPanelBody}>
              <Image
                source={playStoreQrImage}
                style={styles.qrCodeImage}
                accessibilityLabel="Scan to open Kido on Google Play"
              />
              <AppText translate={false} style={styles.qrPanelCaption}>
                {isSw ? "Changanua ili kupakua" : "Scan to install"}
              </AppText>
              <AppText translate={false} style={styles.qrPanelDetail}>
                {isSw ? "Kido kwenye Google Play" : "Kido from Google Play"}
              </AppText>
            </View>
          ) : null}
        </View>
      )}

      {isMobileWeb && (
        <Animated.View
          pointerEvents={mobileGetKidoVisible ? "box-none" : "none"}
          accessibilityElementsHidden={!mobileGetKidoVisible}
          style={[
            styles.mobileGetKidoContainer,
            { opacity: mobileBarOpacity, transform: [{ translateY: mobileBarTranslateY }] },
          ]}
        >
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={isSw ? "Pata Kido kutoka Google Play" : "Get Kido from Google Play"}
            onPress={() => void Linking.openURL(GOOGLE_PLAY_URL).catch(() => undefined)}
            style={styles.mobileGetKidoButton}
          >
            <AppText translate={false} style={styles.mobileGetKidoText}>
              {isSw ? "Pata Kido" : "Get Kido"}
            </AppText>
          </Pressable>
        </Animated.View>
      )}

      {/* Full-Page Shimmering Skeleton Loader while images are preloading */}
      {!skeletonDone && (
        <Animated.View
          pointerEvents={imagesLoaded ? "none" : "auto"}
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: "#FDF8F0",
              zIndex: 999,
              opacity: skeletonOpacity,
            },
          ]}
        >
          <WelcomeSkeleton />
        </Animated.View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#FDF8F0",
  },
  scrollContent: {
    paddingBottom: 48,
  },
  scrollContentWithFloatingCta: {
    paddingBottom: 112,
  },

  // Navbar
  navbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(80, 54, 23, 0.08)",
    backgroundColor: "#FFFFFF",
  },
  navbarWide: {
    maxWidth: 1180,
    width: "100%",
    alignSelf: "center",
    borderRadius: 24,
    marginTop: 8,
    marginHorizontal: 16,
    paddingHorizontal: 28,
    borderWidth: 1,
    borderColor: "rgba(80, 54, 23, 0.08)",
  },
  navLogoContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  navLogo: {
    width: 104,
    height: 38,
  },
  navActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  langPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F3F4F6",
    borderRadius: 18,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  langText: {
    fontFamily: "FredokaMedium",
    fontSize: 12,
    color: "#6B7280",
  },
  langActive: {
    color: "#1E293B",
    fontFamily: "FredokaBold",
  },
  langDivider: {
    width: 1,
    height: 12,
    backgroundColor: "#D1D5DB",
    marginHorizontal: 6,
  },
  navTeacherButton: {
    backgroundColor: "#FFF7E6",
    borderColor: "#E9B95D",
    borderWidth: 1,
    borderRadius: 18,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  navTeacherButtonText: {
    fontFamily: "FredokaBold",
    fontSize: 13,
    color: "#68451B",
  },

  // Hero Section
  heroSection: {
    paddingHorizontal: 20,
    paddingTop: 32,
    paddingBottom: 28,
    position: "relative",
    overflow: "hidden",
  },
  heroSectionWide: {
    maxWidth: 1180,
    width: "100%",
    alignSelf: "center",
    paddingTop: 44,
  },
  sunDecor: {
    position: "absolute",
    top: 6,
    right: 18,
    width: 86,
    height: 86,
    opacity: 0.92,
  },
  sunLottie: {
    width: "100%",
    height: "100%",
  },
  parrotDecor: {
    position: "absolute",
    top: 68,
    right: 80,
    width: 76,
    height: 76,
    opacity: 0.95,
  },
  parrotLottie: {
    width: "100%",
    height: "100%",
  },
  heroContentGrid: {
    flexDirection: "column",
    alignItems: "center",
  },
  heroContentGridWide: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 32,
  },
  heroLeftCol: {
    width: "100%",
    alignItems: "center",
  },
  heroLeftColWide: {
    width: "54%",
    alignItems: "flex-start",
  },
  heroRightCol: {
    width: "100%",
    alignItems: "center",
    marginTop: 28,
  },
  heroRightColWide: {
    width: "42%",
    marginTop: 0,
  },
  heroTitle: {
    fontFamily: "FredokaBold",
    fontSize: 42,
    lineHeight: 48,
    color: "#451A03",
    textAlign: "center",
    marginBottom: 12,
  },
  heroSubtitle: {
    fontFamily: "FredokaMedium",
    fontSize: 16,
    lineHeight: 24,
    color: "#78350F",
    textAlign: "center",
    maxWidth: 620,
    marginBottom: 20,
  },
  qrDownloadPanel: {
    position: "absolute",
    top: 116,
    right: 12,
    zIndex: 80,
    width: 164,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E7E5E4",
    backgroundColor: "#FFFFFF",
    shadowColor: "#292524",
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 6,
  },
  qrPanelHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  qrPanelTitle: {
    color: "#352B26",
    fontFamily: "FredokaBold",
    fontSize: 14,
  },
  qrPanelToggle: {
    width: 25,
    height: 25,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 13,
    backgroundColor: "#FFF4D0",
  },
  qrPanelToggleText: {
    color: "#A66A00",
    fontFamily: "FredokaBold",
    fontSize: 19,
    lineHeight: 21,
  },
  qrPanelBody: {
    alignItems: "center",
  },
  qrCodeImage: {
    width: 116,
    height: 116,
  },
  qrPanelCaption: {
    marginTop: 7,
    color: "#352B26",
    fontFamily: "FredokaBold",
    fontSize: 12,
    textAlign: "center",
  },
  qrPanelDetail: {
    marginTop: 2,
    color: "#75665B",
    fontFamily: "FredokaRegular",
    fontSize: 10,
    textAlign: "center",
  },
  mobileGetKidoContainer: {
    position: "fixed",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: "rgba(255, 255, 255, 0.97)",
    borderTopWidth: 1,
    borderTopColor: "#EAE5DC",
  } as any,
  mobileGetKidoButton: {
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    paddingHorizontal: 30,
    borderRadius: 30,
    backgroundColor: "#F2B82D",
    shadowColor: "#493313",
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  mobileGetKidoText: {
    color: "#493313",
    fontFamily: "FredokaBold",
    fontSize: 18,
  },
  heroButtonsWrap: {
    marginBottom: 20,
  },
  primaryCtaButton: {
    backgroundColor: "#F59E0B",
    paddingVertical: 16,
    paddingHorizontal: 38,
    borderRadius: 30,
  },
  primaryCtaText: {
    fontFamily: "FredokaBold",
    fontSize: 20,
    color: "#FFFFFF",
    letterSpacing: 0.5,
  },

  // Hero Phone Showcase Frame
  phoneShowcaseContainer: {
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
  },
  phoneFrame: {
    width: 250,
    height: 520,
    borderRadius: 36,
    backgroundColor: "#1E293B",
    borderWidth: 8,
    borderColor: "#0F172A",
    overflow: "hidden",
    alignItems: "center",
    position: "relative",
  },
  phoneSpeaker: {
    width: 54,
    height: 5,
    borderRadius: 3,
    backgroundColor: "#475569",
    marginTop: 6,
    marginBottom: 6,
    zIndex: 10,
  },
  phoneScreenImage: {
    width: "100%",
    height: 495,
    borderRadius: 26,
    backgroundColor: "#E6DFD5",
  },
  phoneGlassShine: {
    position: "absolute",
    top: 0,
    right: 0,
    width: 70,
    height: "100%",
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    transform: [{ skewX: "-20deg" }],
  },

  // Floating Stat Badges around Phone
  floatingStatBadge: {
    position: "absolute",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(255, 255, 255, 0.98)",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "rgba(245, 158, 11, 0.4)",
    zIndex: 20,
  },
  floatingStatTopLeft: {
    top: 24,
    left: -24,
  },
  floatingStatBottomRight: {
    bottom: 40,
    right: -24,
  },
  floatingStatBottomLeft: {
    bottom: 90,
    left: -20,
  },
  floatingStatIcon: {
    width: 24,
    height: 24,
  },
  floatingStatNum: {
    fontFamily: "FredokaBold",
    fontSize: 14,
    color: "#451A03",
  },
  floatingStatLabel: {
    fontFamily: "FredokaMedium",
    fontSize: 10,
    color: "#6B7280",
  },

  // Stats / Highlights Row
  highlightRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 14,
    width: "100%",
    marginTop: 26,
  },
  highlightCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: "center",
    minWidth: 120,
    borderWidth: 1.5,
    borderColor: "rgba(80, 54, 23, 0.1)",
  },
  highlightIcon: {
    width: 28,
    height: 28,
    marginBottom: 6,
  },
  highlightNum: {
    fontFamily: "FredokaBold",
    fontSize: 18,
    color: "#451A03",
  },
  highlightLabel: {
    fontFamily: "FredokaMedium",
    fontSize: 12,
    color: "#78350F",
    marginTop: 2,
    textAlign: "center",
  },

  // Section Headers
  sectionContainer: {
    paddingHorizontal: 20,
    paddingVertical: 32,
    maxWidth: 1180,
    width: "100%",
    alignSelf: "center",
  },
  sectionHeaderWrap: {
    alignItems: "center",
    marginBottom: 28,
  },
  sectionTag: {
    backgroundColor: "#E0E7FF",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginBottom: 8,
  },
  sectionTagText: {
    fontFamily: "FredokaBold",
    fontSize: 12,
    color: "#4338CA",
    letterSpacing: 0.5,
  },
  sectionTitle: {
    fontFamily: "FredokaBold",
    fontSize: 32,
    lineHeight: 38,
    color: "#451A03",
    textAlign: "center",
    marginBottom: 6,
  },
  sectionSubtitle: {
    fontFamily: "FredokaRegular",
    fontSize: 16,
    lineHeight: 22,
    color: "#78350F",
    textAlign: "center",
    maxWidth: 640,
  },

  // Screenshot Showcase Tabs
  screenshotTabsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    marginTop: 14,
  },
  screenshotTabPill: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderWidth: 1.5,
  },
  screenshotTabPillActive: {
    backgroundColor: "#F59E0B",
    borderColor: "#D97706",
  },
  screenshotTabPillText: {
    fontFamily: "FredokaBold",
    fontSize: 12,
    color: "#4B5563",
  },
  screenshotTabPillTextActive: {
    color: "#FFFFFF",
  },

  // 3 Phone Gallery Row
  screensRow: {
    flexDirection: "column",
    gap: 24,
    alignItems: "center",
  },
  screensRowWide: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  screenShowcaseCard: {
    width: "100%",
    maxWidth: 360,
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    padding: 16,
    borderWidth: 2,
    borderColor: "rgba(80, 54, 23, 0.08)",
  },
  screenShowcaseCardTablet: {
    width: "48%",
  },
  screenShowcaseCardWide: {
    width: "31.8%",
    maxWidth: 360,
  },
  screenShowcaseCardSpotlight: {
    borderColor: "#F59E0B",
    borderWidth: 3,
    backgroundColor: "#FFFDF7",
  },

  // Device Frame for Gallery
  deviceFrame: {
    width: 220,
    height: 470,
    borderRadius: 32,
    backgroundColor: "#1E293B",
    borderWidth: 7,
    borderColor: "#0F172A",
    overflow: "hidden",
    alignItems: "center",
    position: "relative",
    marginBottom: 16,
  },
  deviceScreenImage: {
    width: "100%",
    height: 446,
    borderRadius: 24,
    backgroundColor: "#E6DFD5",
  },
  deviceGlass: {
    position: "absolute",
    top: 0,
    right: 0,
    width: 60,
    height: "100%",
    backgroundColor: "rgba(255, 255, 255, 0.07)",
    transform: [{ skewX: "-20deg" }],
  },

  // Device Info Box
  deviceInfoBox: {
    width: "100%",
    alignItems: "center",
  },
  deviceBadge: {
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginBottom: 8,
  },
  deviceBadgeText: {
    fontFamily: "FredokaBold",
    fontSize: 11,
  },
  deviceTitle: {
    fontFamily: "FredokaBold",
    fontSize: 19,
    color: "#451A03",
    textAlign: "center",
    marginBottom: 6,
  },
  deviceDesc: {
    fontFamily: "FredokaRegular",
    fontSize: 13,
    lineHeight: 18,
    color: "#4B5563",
    textAlign: "center",
    marginBottom: 12,
  },
  deviceFeatureList: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 6,
  },
  deviceFeaturePill: {
    backgroundColor: "#F3F4F6",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  deviceFeatureText: {
    fontFamily: "FredokaMedium",
    fontSize: 11,
    color: "#374151",
  },

  // 4 Heroes Grid
  heroesGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 18,
  },
  heroesGridWide: {
    justifyContent: "space-between",
  },
  heroCardWrapper: {
    width: "100%",
    maxWidth: 360,
  },
  heroCardWrapperTablet: {
    width: "47%",
  },
  heroCardWrapperWide: {
    width: "23.5%",
    maxWidth: 275,
  },
  heroCard: {
    borderRadius: 24,
    padding: 18,
    alignItems: "center",
    borderWidth: 2.5,
    position: "relative",
  },
  heroCardSelected: {
    borderWidth: 3.5,
  },
  selectedRibbon: {
    position: "absolute",
    top: -12,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 4,
    zIndex: 10,
  },
  selectedRibbonText: {
    fontFamily: "FredokaBold",
    fontSize: 12,
    color: "#FFFFFF",
  },
  heroAvatarContainer: {
    marginTop: 6,
    marginBottom: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  heroCardBody: {
    width: "100%",
    alignItems: "center",
  },
  heroName: {
    fontFamily: "FredokaBold",
    fontSize: 24,
    textAlign: "center",
  },
  heroRole: {
    fontFamily: "FredokaMedium",
    fontSize: 13,
    color: "#6B7280",
    marginBottom: 6,
  },
  heroBadgePill: {
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginBottom: 10,
  },
  heroBadgeText: {
    fontFamily: "FredokaBold",
    fontSize: 11,
  },
  heroCatchphrase: {
    fontFamily: "FredokaMedium",
    fontStyle: "italic",
    fontSize: 12,
    lineHeight: 16,
    color: "#4B5563",
    textAlign: "center",
    marginBottom: 12,
    minHeight: 34,
  },
  heroSkillsRow: {
    width: "100%",
    gap: 4,
    marginBottom: 16,
  },
  skillPill: {
    backgroundColor: "rgba(255, 255, 255, 0.7)",
    borderRadius: 8,
    paddingVertical: 3,
    paddingHorizontal: 8,
  },
  skillPillText: {
    fontFamily: "FredokaMedium",
    fontSize: 11,
    color: "#374151",
  },
  chooseBuddyButton: {
    width: "100%",
    paddingVertical: 11,
    borderRadius: 16,
    alignItems: "center",
  },
  chooseBuddyButtonActive: {
    paddingVertical: 11,
  },
  chooseBuddyButtonText: {
    fontFamily: "FredokaBold",
    fontSize: 14,
    color: "#FFFFFF",
  },

  // Lands Section
  landsRow: {
    flexDirection: "column",
    gap: 20,
  },
  landsRowWide: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  landCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "rgba(80, 54, 23, 0.1)",
  },
  landCardWide: {
    width: "48.5%",
  },
  landImage: {
    width: "100%",
    height: 190,
    backgroundColor: "#E6DFD5",
  },
  landCardContent: {
    padding: 20,
  },
  landHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  landName: {
    fontFamily: "FredokaBold",
    fontSize: 20,
    color: "#451A03",
  },
  landTag: {
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  landTagText: {
    fontFamily: "FredokaBold",
    fontSize: 12,
    color: "#D97706",
  },
  landDescription: {
    fontFamily: "FredokaRegular",
    fontSize: 14,
    lineHeight: 20,
    color: "#6B7280",
    marginBottom: 14,
  },
  landHighlights: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  landHighlightItem: {
    fontFamily: "FredokaMedium",
    fontSize: 12,
    color: "#374151",
    backgroundColor: "#F3F4F6",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },

  // Features Grid
  featuresGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 16,
  },
  featuresGridWide: {
    gap: 20,
  },
  featureBox: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 20,
    width: "100%",
    maxWidth: 550,
    borderWidth: 1.5,
    borderColor: "rgba(80, 54, 23, 0.1)",
  },
  featureIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  featureIcon: {
    width: 28,
    height: 28,
  },
  featureTitle: {
    fontFamily: "FredokaBold",
    fontSize: 18,
    color: "#451A03",
    marginBottom: 6,
  },
  featureDesc: {
    fontFamily: "FredokaRegular",
    fontSize: 14,
    lineHeight: 20,
    color: "#6B7280",
  },

  // Steps Section
  stepsSection: {
    paddingHorizontal: 20,
    paddingVertical: 36,
    backgroundColor: "#FFFBEB",
    marginTop: 20,
    borderTopWidth: 2,
    borderBottomWidth: 2,
    borderColor: "#FDE68A",
    alignItems: "center",
  },
  stepsHeading: {
    fontFamily: "FredokaBold",
    fontSize: 28,
    color: "#92400E",
    marginBottom: 24,
    textAlign: "center",
  },
  stepsRow: {
    flexDirection: "column",
    gap: 18,
    width: "100%",
    maxWidth: 1000,
  },
  stepsRowWide: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  stepCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 20,
    alignItems: "center",
    flex: 1,
    borderWidth: 1.5,
    borderColor: "#FDE68A",
  },
  stepCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  stepNum: {
    fontFamily: "FredokaBold",
    fontSize: 20,
    color: "#FFFFFF",
  },
  stepTitle: {
    fontFamily: "FredokaBold",
    fontSize: 17,
    color: "#451A03",
    marginBottom: 6,
    textAlign: "center",
  },
  stepText: {
    fontFamily: "FredokaRegular",
    fontSize: 13,
    lineHeight: 18,
    color: "#6B7280",
    textAlign: "center",
  },

  // Parents Section
  parentsSection: {
    paddingHorizontal: 20,
    paddingVertical: 36,
    maxWidth: 1000,
    width: "100%",
    alignSelf: "center",
  },
  parentsCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 26,
    padding: 26,
    borderWidth: 2,
    borderColor: "#E5E7EB",
  },
  parentsBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#EEF2FF",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginBottom: 10,
  },
  parentsBadgeText: {
    fontFamily: "FredokaBold",
    fontSize: 12,
    color: "#4338CA",
  },
  parentsTitle: {
    fontFamily: "FredokaBold",
    fontSize: 22,
    color: "#1E293B",
    marginBottom: 8,
  },
  parentsDesc: {
    fontFamily: "FredokaRegular",
    fontSize: 14,
    lineHeight: 22,
    color: "#4B5563",
    marginBottom: 18,
  },
  parentCheckGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  parentCheckItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    width: "48%",
    minWidth: 240,
  },
  pricingGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 14,
  },
  pricingGridTablet: {
    justifyContent: "space-between",
  },
  pricingGridWide: {
    justifyContent: "center",
    gap: 18,
  },
  pricingCard: {
    width: "100%",
    maxWidth: 360,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    borderWidth: 2,
    borderColor: "#EADFCA",
    paddingHorizontal: 14,
    paddingVertical: 18,
    minHeight: 168,
    shadowColor: "#493313",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 2,
  },
  pricingCardFeatured: {
    backgroundColor: "#FFF9E8",
    borderColor: "#F0B92F",
  },
  pricingCardBest: {
    backgroundColor: "#EFF8EF",
    borderColor: "#7EB989",
  },
  pricingBadgeSlot: {
    height: 27,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 5,
  },
  pricingBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9,
    backgroundColor: "#F2B82D",
  },
  pricingBadgeBest: {
    backgroundColor: "#63AA72",
  },
  pricingBadgeText: {
    color: "#493313",
    fontFamily: "FredokaBold",
    fontSize: 9,
    letterSpacing: 0.5,
  },
  pricingBadgeBestText: {
    color: "#FFFFFF",
  },
  pricingCardTablet: {
    width: "31%",
  },
  pricingCardWide: {
    width: "31%",
  },
  pricingPeriod: {
    fontFamily: "FredokaBold",
    fontSize: 12,
    letterSpacing: 1,
    color: "#75665B",
    marginBottom: 4,
  },
  pricingAmountRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
  },
  pricingCurrency: {
    fontFamily: "FredokaMedium",
    fontSize: 15,
    color: "#92400E",
  },
  pricingAmount: {
    fontFamily: "FredokaBold",
    fontSize: 30,
    color: "#352B26",
  },
  checkIcon: {
    width: 20,
    height: 20,
  },
  checkText: {
    fontFamily: "FredokaMedium",
    fontSize: 13,
    color: "#374151",
  },

  // Grand CTA
  grandCtaContainer: {
    paddingHorizontal: 20,
    paddingVertical: 20,
    maxWidth: 960,
    width: "100%",
    alignSelf: "center",
  },
  grandCtaCard: {
    backgroundColor: "#F59E0B",
    borderRadius: 30,
    paddingVertical: 36,
    paddingHorizontal: 24,
    alignItems: "center",
  },
  grandCtaSquadRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "flex-end",
    gap: 8,
    marginBottom: 16,
  },
  grandCtaAvatarWrap: {
    backgroundColor: "rgba(255,255,255,0.25)",
    borderRadius: 18,
    padding: 4,
  },
  grandCtaTitle: {
    fontFamily: "FredokaBold",
    fontSize: 28,
    lineHeight: 34,
    color: "#FFFFFF",
    textAlign: "center",
    marginBottom: 8,
  },
  grandCtaSub: {
    fontFamily: "FredokaMedium",
    fontSize: 15,
    lineHeight: 22,
    color: "#FEF3C7",
    textAlign: "center",
    maxWidth: 600,
    marginBottom: 24,
  },
  grandCtaButton: {
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    paddingVertical: 16,
    paddingHorizontal: 38,
  },
  grandCtaButtonText: {
    fontFamily: "FredokaBold",
    fontSize: 18,
    color: "#B45309",
  },

  // Footer
  footer: {
    alignItems: "center",
    width: "100%",
    paddingHorizontal: 20,
    paddingTop: 32,
    paddingBottom: 16,
  },
  contactInfoCard: {
    width: "100%",
    maxWidth: 920,
    alignItems: "stretch",
    backgroundColor: "#FFFFFF",
    borderColor: "#FDE68A",
    borderWidth: 1.5,
    borderRadius: 24,
    paddingHorizontal: 22,
    paddingVertical: 22,
    marginBottom: 24,
    shadowColor: "#78350F",
    shadowOpacity: 0.1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 7 },
    elevation: 4,
  },
  contactInfoHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
  },
  contactInfoHeading: {
    flex: 1,
  },
  contactInfoEyebrow: {
    color: "#B45309",
    fontFamily: "FredokaBold",
    fontSize: 10,
    letterSpacing: 1.5,
    marginBottom: 2,
  },
  contactInfoTitle: {
    color: "#292524",
    fontFamily: "FredokaBold",
    fontSize: 22,
  },
  contactInfoDivider: {
    height: 1,
    backgroundColor: "#F3F4F6",
    marginVertical: 16,
  },
  contactInfoAddressRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  contactInfoRowIcon: {
    width: 20,
    height: 20,
  },
  contactInfoText: {
    flex: 1,
    color: "#57534E",
    fontFamily: "FredokaRegular",
    fontSize: 14,
    lineHeight: 20,
  },
  contactInfoActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 13,
  },
  contactInfoAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    minHeight: 40,
    backgroundColor: "#FFFBEB",
    borderColor: "#FEF3C7",
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  contactInfoActionIcon: {
    fontSize: 14,
  },
  contactInfoEmail: {
    color: "#92400E",
    fontFamily: "FredokaBold",
    fontSize: 13,
    flexShrink: 1,
  },
  contactInfoSocialRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  contactInfoSocialButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#292524",
    shadowOpacity: 0.12,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  contactInfoSocialIcon: {
    color: "#FFFFFF",
    textAlign: "center",
    fontFamily: "FredokaBold",
    fontSize: 20,
  },
  footerLogo: {
    width: 90,
    height: 32,
    marginBottom: 8,
  },
  footerCopy: {
    fontFamily: "FredokaMedium",
    fontSize: 12,
    color: "#9CA3AF",
    marginBottom: 2,
  },
  footerMadeWith: {
    fontFamily: "FredokaRegular",
    fontSize: 12,
    color: "#9CA3AF",
  },

});
