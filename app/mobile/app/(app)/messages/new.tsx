import { useEffect } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { auth } from "../../../lib/firebase";
import { ensureShiftChat } from "../../../lib/chat";
import { getUserProfile } from "../../../lib/profile";

const BLUE = "#1D4ED8";

export default function NewChatScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    otherUid?: string;
    shiftId?: string;
    shiftTitle?: string;
  }>();
  const otherUid = (params.otherUid ?? "").toString();
  const shiftId = (params.shiftId ?? "").toString();
  const shiftTitle = (params.shiftTitle ?? "").toString();
  const uid = auth.currentUser?.uid ?? "";

  useEffect(() => {
    let cancelled = false;
    if (!uid) {
      router.replace("/(auth)/login");
      return;
    }
    if (!otherUid || !shiftId) {
      router.replace("/(app)/messages");
      return;
    }

    void (async () => {
      const [chatId, profile] = await Promise.all([
        ensureShiftChat({ otherUid, shiftId, shiftTitle }),
        getUserProfile(otherUid),
      ]);
      if (cancelled) return;
      const title =
        profile?.businessName?.trim() ||
        profile?.fullName?.trim() ||
        `User ${otherUid.slice(0, 6)}`;
      router.replace({
        pathname: "/(app)/messages/[chatId]",
        params: { chatId, otherUid, title, shiftId, shiftTitle },
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [otherUid, router, shiftId, shiftTitle, uid]);

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={BLUE} />
        <Text style={styles.text}>Opening chat…</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F6F8FC" },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10 },
  text: { color: "#475569", fontWeight: "800" },
});

