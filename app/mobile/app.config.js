const path = require("path");

// Always load app/mobile/.env (Gradle/Expo may run this file with cwd != app/mobile)
// require("dotenv").config({ path: path.resolve(__dirname, ".env") });

module.exports = {
    expo: {
        name: "short-term-shift-work-marketplace",
        slug: "short-term-shift-work-marketplace",
        version: "1.0.0",
        orientation: "portrait",
        icon: "./assets/images/icon.png",
        scheme: "shorttermshiftworkmarketplace",
        userInterfaceStyle: "automatic",
        newArchEnabled: true,
        ios: {
            supportsTablet: true,
            bundleIdentifier: "com.group10.shorttermshiftworkmarketplace",
            infoPlist: {
                NSLocationWhenInUseUsageDescription:
                    "We use your location to show nearby shifts.",
            },
        },
        android: {
            package: "com.group10.shorttermshiftworkmarketplace",
            config: {
                googleMaps: {
                    apiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY,
                },
            },
            permissions: ["ACCESS_COARSE_LOCATION", "ACCESS_FINE_LOCATION"],
            adaptiveIcon: {
                backgroundColor: "#E6F4FE",
                foregroundImage: "./assets/images/android-icon-foreground.png",
                backgroundImage: "./assets/images/android-icon-background.png",
                monochromeImage: "./assets/images/android-icon-monochrome.png",
            },
            edgeToEdgeEnabled: true,
            predictiveBackGestureEnabled: false,
        },
        web: {
            output: "static",
            favicon: "./assets/images/favicon.png",
        },
        plugins: [
            "expo-router",
            [
                "expo-splash-screen",
                {
                    image: "./assets/images/splash-icon.png",
                    imageWidth: 200,
                    resizeMode: "contain",
                    backgroundColor: "#ffffff",
                    dark: {
                        backgroundColor: "#000000",
                    },
                },
            ],
            [
                "@stripe/stripe-react-native",
                {
                    merchantIdentifier:
                        "merchant.com.group10.shorttermshiftworkmarketplace",
                },
            ],
            "@react-native-community/datetimepicker",
        ],
        experiments: {
            typedRoutes: true,
            reactCompiler: true,
        },
        extra: {
            router: {},
            eas: {
                projectId: "07b2405e-b79e-4ec0-9b0d-99cfab9d4af3",
            },
        },
        owner: "group10-tcd-gdp",
    },
};